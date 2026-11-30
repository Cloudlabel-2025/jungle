import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {registryModels,closeCollegeConnections} from "../lib/college-registry.js";

test("CMS registry reuses matching connections and retires stale network settings after hot reload",{skip:!process.env.TEST_MONGODB_URI},async()=>{
  const previous={...process.env};
  try{
    process.env.MASTER_MONGODB_URI=process.env.TEST_MONGODB_URI;
    process.env.MASTER_DB_NAME=`cms_network_${randomUUID().replaceAll('-','')}`;
    process.env.MONGODB_IP_FAMILY="4";
    const first=await registryModels();
    assert.equal((await registryModels()).connection,first.connection);
    assert.equal((await first.connection.db.command({ping:1})).ok,1);
    process.env.MONGODB_IP_FAMILY="auto";
    const recovered=await registryModels();
    assert.notEqual(recovered.connection,first.connection);
    assert.equal((await recovered.connection.db.command({ping:1})).ok,1);
    assert.equal((await registryModels()).connection,recovered.connection);
    await first.connection.close();
  }finally{
    await closeCollegeConnections();
    for(const key of ["MASTER_MONGODB_URI","MASTER_DB_NAME","MONGODB_IP_FAMILY"]){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
  }
});
