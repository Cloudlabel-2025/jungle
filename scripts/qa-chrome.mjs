// Minimal local headless-browser test adapter; no user browser profile is used.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
export async function qaChrome({ executable, profile }) {
  await mkdir(profile, { recursive: true });
  const process = spawn(
    executable,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      "about:blank",
    ],
    { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
  );
  let output = "";
  const endpoint = await new Promise((resolve, reject) => {
    const deadline = setTimeout(
      () => reject(new Error("Local headless Chrome did not start.")),
      15000,
    );
    process.stderr.on("data", (bytes) => {
      output += bytes;
      const found = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (found) {
        clearTimeout(deadline);
        resolve(found[1]);
      }
    });
    process.once("error", (error) => {
      clearTimeout(deadline);
      reject(error);
    });
    process.once("exit",code=>{if(!/DevTools listening on/.test(output)){clearTimeout(deadline);reject(new Error(`Headless browser exited before startup (${code}). ${output.slice(-500)}`));}});
  });
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map(),
    listeners = new Set();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      message.error
        ? entry.reject(new Error(message.error.message))
        : entry.resolve(message.result);
    } else for (const listener of listeners) listener(message);
  });
  function call(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const key = ++id,
        timer = setTimeout(() => {
          pending.delete(key);
          reject(new Error(`Browser test command timed out: ${method}`));
        }, 30000);
      pending.set(key, { resolve, reject, timer });
      socket.send(
        JSON.stringify({
          id: key,
          method,
          params,
          ...(sessionId ? { sessionId } : {}),
        }),
      );
    });
  }
  return {
    async page({ width = 390, height = 844, mobile = true, context } = {}) {
      const browserContextId =
        context || (await call("Target.createBrowserContext")).browserContextId;
      const { targetId } = await call("Target.createTarget", {
        url: "about:blank",
        browserContextId,
      });
      const { sessionId } = await call("Target.attachToTarget", {
        targetId,
        flatten: true,
      });
      const command = (method, params) => call(method, params, sessionId);
      await command("Page.enable");
      await command("Runtime.enable");
      await command("Network.enable");
      await call("Target.activateTarget",{targetId});
      await command("Page.bringToFront");
      await command("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        mobile,
        deviceScaleFactor: 1,
      });
      await command("Emulation.setTouchEmulationEnabled", { enabled: mobile });
      const page = {
        errors:[],
        context: browserContextId,
        command,
        async evaluate(expression) {
          const result = await command("Runtime.evaluate", {
            expression,
            returnByValue: true,
            awaitPromise: true,
          });
          if (result.exceptionDetails)
            throw new Error(
              result.exceptionDetails.exception?.description ||
                result.exceptionDetails.text,
            );
          return result.result?.value;
        },
        async navigate(url) {
          return command("Page.navigate", { url });
        },
        async screenshot(path) {
          const { data } = await command("Page.captureScreenshot", {
            format: "png",
            captureBeyondViewport: false,
          });
          const { writeFile } = await import("node:fs/promises");
          await writeFile(path, Buffer.from(data, "base64"));
        },
        listen(listener) {
          const wrapped = (event) => {
            if (event.sessionId === sessionId) listener(event);
          };
          listeners.add(wrapped);
          return () => listeners.delete(wrapped);
        },
      };
      page.listen(event=>{if(event.method==="Runtime.exceptionThrown")page.errors.push(event.params.exceptionDetails.exception?.description||event.params.exceptionDetails.text);});
      return page;
    },
    async close() {
      try {
        await call("Browser.close");
      } catch {}
      socket.close();
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error("Browser closed"));
      }
      pending.clear();
      if (process.exitCode === null) process.kill();
    },
  };
}
