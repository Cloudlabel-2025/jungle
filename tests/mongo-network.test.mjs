import test from "node:test";
import assert from "node:assert/strict";
import {mongoNetworkOptions} from "../lib/mongo-network.js";

test("MongoDB uses IPv4 to avoid broken synthesized IPv6 routes",()=>{
  assert.deepEqual(mongoNetworkOptions({}),{connectTimeoutMS:8000,family:4});
});
test("IPv6-only deployments and automatic family selection remain configurable",()=>{
  assert.equal(mongoNetworkOptions({MONGODB_IP_FAMILY:"6"}).family,6);
  assert.deepEqual(mongoNetworkOptions({MONGODB_IP_FAMILY:"auto"}),{connectTimeoutMS:8000,autoSelectFamily:true});
  assert.throws(()=>mongoNetworkOptions({MONGODB_IP_FAMILY:"invalid"}),/must be 4, 6 or auto/);
});
