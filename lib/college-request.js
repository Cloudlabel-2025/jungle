import { cookies, headers } from "next/headers";
import { notFound,redirect } from "next/navigation";
import { collegeEntryCookie, collegeEntryHeader, collegeRequestPathHeader, validCollegeAddress } from "./college-routing.js";
import {collegePortalHref,collegePortalTarget,parseCollegePortalPath} from "./college-portal-path.js";
import { tokenClaims } from "./session-token.js";
import { tenancyEnabled, runWithCollege } from "./college-context.js";
import { contextForCollege, collegeSignInSelector, collegeError } from "./college-registry.js";
import { boundedJson } from "./request-body.js";
import { allowedWriteOrigin } from "./request-origin.js";
import { passwordChangeRequired } from "./college-password.js";
import {globalCollegeHeader,globalCohortHeader} from "./global-cc-path.js";
import {globalCCWorkspace} from "./global-cc.js";
import {globalCCPageContext} from "./global-cc-page-context.js";
import {currentPlatformAdmin,clearPlatformSession} from "./platform-session.js";
import {randomUUID} from "node:crypto";
import {registryModels} from "./college-registry.js";
import {discussionOnly,discussionApiAllowed} from "./discussion-identity.js";
import {models,connect} from "./db.js";

const privateHeaders = { "Cache-Control": "private, no-store" };
export async function selectedCollegeContext() {
  const slug = (await headers()).get(collegeEntryHeader) || (await cookies()).get(collegeEntryCookie)?.value;
  if (!slug) return null;
  if (!validCollegeAddress(slug)) throw collegeError("College URL not found.", 404);
  return contextForCollege({ slug });
}
export function collegeRoute(handler) {
  return async (request, args) => {
    const globalCollege=request.headers.get(globalCollegeHeader),globalCohort=request.headers.get(globalCohortHeader);
    if(globalCollege||globalCohort) {
      let audit;
      try {
        if(!globalCollege||!globalCohort)throw collegeError("Choose a college and cohort in CMS.",400);
        if(!["GET","HEAD"].includes(request.method)&&!allowedWriteOrigin(request))throw collegeError("Cross-origin writes are not allowed.",403);
        const admin=await currentPlatformAdmin();if(!admin)throw collegeError("CC sign-in required.",401);
        const path=new URL(request.url).pathname;
        if(path.endsWith("/auth/logout")){await clearPlatformSession();return Response.json({success:true},{headers:privateHeaders});}
        if(/\/auth\/(?:login|password|personas)$/.test(path))throw collegeError("Manage your CC account in CMS.",403);
        const context=await globalCCWorkspace(admin._id,globalCollege,globalCohort);
        const expected=request.headers.get("x-codewild-college");if(expected&&expected!==globalCollege)throw collegeError("College context changed. Reload this workspace.",409);
        if(!["GET","HEAD"].includes(request.method)) {
          const {PlatformAudit}=await registryModels();audit=await PlatformAudit.create({_id:randomUUID(),actor:admin._id,collegeId:globalCollege,action:"CC_WORKSPACE_ACTION",detail:{cohortId:globalCohort,path,method:request.method,state:"REQUESTED"}});
        }
        const response=await runWithCollege(context,()=>handler(request,args));
        if(audit) {audit.detail={...audit.detail,status:response.status,state:response.ok?"COMPLETED":"REJECTED"};await audit.save();}
        response.headers.set("Cache-Control","private, no-store");return response;
      }catch(error){if(audit){audit.detail={...audit.detail,status:error.status||503,state:"FAILED"};await audit.save().catch(()=>{});}return Response.json({error:error.status?error.message:"College workspace unavailable."},{status:error.status||503,headers:privateHeaders});}
    }
    if (!tenancyEnabled()) {
      const claims=tokenClaims((await cookies()).get("codewild_session")?.value||"");
      if(claims?.sub) {
        await connect();const account=await models.User.findById(claims.sub).select("role").lean();
        if(discussionOnly(account)&&!discussionApiAllowed(new URL(request.url).pathname,request.method))return Response.json({error:"This account has discussion-only access."},{status:403,headers:privateHeaders});
      }
      return handler(request,args);
    }
    try {
      const pathname = new URL(request.url).pathname;
      const path = parseCollegePortalPath(pathname)?.target || pathname;
      const login = path === "/api/auth/login" && request.method === "POST";
      const jar = await cookies();
      const trustedPortalSlug = request.headers.get(collegeEntryHeader);
      const portalSlug = trustedPortalSlug || jar.get(collegeEntryCookie)?.value;
      if (!["GET", "HEAD"].includes(request.method) && !allowedWriteOrigin(request, portalSlug ? null : undefined))
        throw collegeError("Cross-origin writes are not allowed.", 403);
      const claims = tokenClaims(jar.get("codewild_session")?.value || "");
      const expected = request.headers.get("x-codewild-college");
      if (path === "/api/auth/logout" && request.method === "POST") {
        if (expected && claims?.collegeId && expected !== claims.collegeId)
          throw collegeError("Your college session changed. Reload before signing out.", 409);
        jar.delete("codewild_session");
        return Response.json({ success: true }, { headers: privateHeaders });
      }
      const loginBody = login ? await boundedJson(request.clone(), 100000) : null;
      const supplied = loginBody && (loginBody.collegeId !== undefined || loginBody.collegeSlug !== undefined)
        ? collegeSignInSelector(loginBody) : null;
      let selector;
      if (trustedPortalSlug) {
        if (!validCollegeAddress(trustedPortalSlug)) throw collegeError("College URL not found.", 404);
        selector = { slug: trustedPortalSlug };
      } else if (login && supplied) {
        // Hosted /c/<slug> portals share a hostname and its last-entry cookie.
        // The rendered login form supplies its college explicitly, so opening
        // another portal in a second tab must not redirect this sign-in.
        selector = supplied;
      } else if (!login && expected) {
        // This header selects a database, never authentication. The signed
        // session's college is checked below before any handler can run.
        selector = { _id: expected };
      } else if (!login && claims?.collegeId) {
        selector = { _id: claims.collegeId };
      } else if (portalSlug) {
        if (!validCollegeAddress(portalSlug)) throw collegeError("College URL not found.", 404);
        selector = { slug: portalSlug };
      } else if (login) {
        selector = collegeSignInSelector(loginBody);
      } else if (claims?.collegeId) selector = { _id: claims.collegeId };
      else if (path === "/api/auth/me")
        return Response.json({ authenticated: false, user: null, tenancy: true,
          serverTime: new Date().toISOString() }, { headers: privateHeaders });
      else if (path === "/api/auth/personas")
        return Response.json({ personas: [], demo: false }, { headers: privateHeaders });
      else throw collegeError("Please sign in to your college.", 401);
      const context = await contextForCollege(selector);
      if (login && trustedPortalSlug) {
        if (supplied) {
          if ((supplied._id && supplied._id !== context.college._id) || (supplied.slug && supplied.slug !== context.college.slug))
            throw collegeError("This sign-in belongs to another college URL.", 403);
        }
      }
      if (!login && !claims?.collegeId) {
        if (path === "/api/auth/me") return Response.json({ authenticated: false, user: null, tenancy: true, serverTime: new Date().toISOString() }, { headers: privateHeaders });
        if (path === "/api/auth/personas") return Response.json({ personas: [], demo: false }, { headers: privateHeaders });
        throw collegeError("Please sign in to this college.", 401);
      }
      if (!login && claims.collegeId !== context.college._id) throw collegeError("Your session belongs to another college. Sign in at this college URL.", 409);
      if (!login && claims.collegeRevision !== context.college.accessRevision)
        throw collegeError("College access changed. Please sign in again.", 401);
      if (!login && expected && expected !== context.college._id)
        throw collegeError("Your college session changed. Reload and sign in again.", 409);
      if (!login && !["GET", "HEAD"].includes(request.method) && request.headers.has("origin") && !expected)
        throw collegeError("Reload this page before saving college data.", 409);
      const response = await runWithCollege(context, async () => {
        if (!login) {
          const account = await context.models.User.findById(claims.sub).select("active authVersion role").lean();
          if(account?.role==="CENTRE_COMMAND")throw collegeError("Sign in to CMS to use your global CC workspace.",401);
          if(discussionOnly(account)&&!discussionApiAllowed(path,request.method))throw collegeError("This account has discussion-only access.",403);
          if (!["/api/auth/me", "/api/auth/personas", "/api/auth/password"].includes(path) && (!account || account.active === false || (account.authVersion || 1) !== (claims.accountVersion || 1))) throw collegeError("Please sign in again.", 401);
          if (!["/api/auth/me", "/api/auth/personas", "/api/auth/password"].includes(path) && await passwordChangeRequired(claims.sub)) return Response.json({ error: "Set your permanent password before continuing.", code: "PASSWORD_CHANGE_REQUIRED" }, { status: 403, headers: privateHeaders });
        }
        return handler(request, args);
      });
      if (login && response.ok && !trustedPortalSlug) {
        jar.set(collegeEntryCookie, context.college.slug, {
          httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 * 3600,
          secure: process.env.NODE_ENV === "production",
        });
      }
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch (error) {
      return Response.json({ error: error.status ? error.message : "College storage is unavailable." },
        { status: error.status || 503, headers: privateHeaders });
    }
  };
}
export async function collegePage(render) {
  const incoming=await headers(),globalCollege=incoming.get(globalCollegeHeader),globalCohort=incoming.get(globalCohortHeader);
  if(globalCollege||globalCohort) {
    const context=await globalCCPageContext(globalCollege,globalCohort);
    if(!context)redirect("/platform");
    return runWithCollege(context,()=>render(context.college));
  }
  if (!tenancyEnabled()) return render(null);
  const claims = tokenClaims((await cookies()).get("codewild_session")?.value || "");
  let entry;
  // An explicit college URL can switch the portal. A remembered entry from
  // another tab must not replace the tenant of an authenticated page request.
  try {
    if ((await headers()).has(collegeEntryHeader) || !claims?.collegeId)
      entry = await selectedCollegeContext();
  }
  catch (error) { if ([403, 404].includes(error.status)) notFound(); throw error; }
  async function inPortal(context){
    const path=incoming.get(collegeRequestPathHeader);
    if(!incoming.has(collegeEntryHeader) && path && !path.startsWith("/api/") && collegePortalTarget(path))
      redirect(collegePortalHref(path,{slug:context.college.slug,pathBased:true}));
    return runWithCollege(context,()=>render(context.college));
  }
  if (entry) return inPortal(entry);
  if (!claims?.collegeId) return render(null);
  // Do not hide storage errors by silently rendering another college.
  let context;
  try { context = await contextForCollege({ _id: claims.collegeId }); }
  catch (error) {
    // Inactive/removed colleges can still reach sign-in for a different college.
    if ([403, 404].includes(error.status)) return render(null);
    throw error;
  }
  if (claims.collegeRevision !== context.college.accessRevision) return render(null);
  return inPortal(context);
}
