import test from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../migration.js";
const bill = {num:"INV-0001", name:"A", phone:"", items:[], total:500, paid:0};
const order = {id:"ORD-0004", work:"Vinyl", done:""};
const source = { bills:[bill,bill], orders:[order,order], shop:{name:"Store"} };
const empty = {mode:"cloud",version:0,data:{bills:[],orders:[]}};
const unexpected = () => assert.fail("unexpected access");
test("no browser reads or writes before owner authentication", async () => {
  for (const mode of ["login","local"]) await migrate({mode},unexpected,unexpected);
});
test("first sync, duplicate IDs, browser preservation and repeat login", async () => {
  const original = structuredClone(source);
  const {state} = await migrate(empty,()=>source,async body=>{
    assert.equal(body.action,"save");
    assert.equal(body.version,0);
    return {version:1};
  });
  assert.deepEqual(source,original);
  assert.deepEqual(state.data.bills,[bill]);
  assert.deepEqual(state.data.orders,[order]);
  assert.equal(state.data.shop.name,"Store");
  await migrate(state,()=>source,unexpected);
});
test("concurrent device payment survives retry and unique records merge",async()=>{
  let calls=0;
  const newer = {...bill, paid:500};
  const {state}=await migrate(empty,()=>source,async body=>{
    calls++;
    if(calls===1) throw Object.assign(Error(),{status:409});
    if(calls===2){
      assert.equal(body,undefined);
      return {mode:"cloud",version:7,data:{bills:[newer],orders:[],shop:{name:"Updated"}}};
    }
    assert.equal(body.version,7);
    assert.deepEqual(body.data.bills,[newer]);
    return {version:8};
  });
  assert.equal(state.data.shop.name,"Updated");
  assert.deepEqual(state.data.orders,[order]);
  assert.equal(state.version,8);
});
test("warn on ID conflicts and preserve completed orders",async()=>{
  const cloud={...empty,data:{bills:[{...bill,name:"B"}],orders:[{...order,done:"today"}],shop:source.shop}};
  const {notice,state}=await migrate(cloud,()=>source,unexpected);
  assert.match(notice,/INV-0001/);
  assert.equal(state.data.orders[0].done,"today");
});
test("failed save can retry and expired sessions return to login",async()=>{
  await assert.rejects(migrate(empty,()=>source,async()=>{throw Error("offline")}),/offline/);
  const {state}=await migrate(empty,()=>source,async()=>({mode:"login"}));
  assert.equal(state.mode,"login");
  assert.equal(empty.data.bills.length,0);
});
