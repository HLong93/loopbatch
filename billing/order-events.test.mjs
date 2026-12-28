import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {syncOrderEvents} from './order-events.mjs'

const events='CREATE TABLE shipsite_events(id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL, props TEXT NOT NULL, occurred_at TEXT NOT NULL, sid TEXT NOT NULL)'
const live='example.com|prod|STO_001'
const sandbox='example.com|test|STO_001'
const now=Date.parse('2026-12-28T08:32:24.123Z')
function fixture(ready=true) {
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
  if(ready) sql.exec(events)
  const db={prepare(s){
    const stmt=sql.prepare(s)
    return {bind:(...args)=>({run:()=>({meta:stmt.run(...args)})})}
  }}
  function add(n,scope=live,kind='order.completed') {
    const ref='ref-'+n
    sql.prepare("INSERT OR IGNORE INTO waffo_intents VALUES(?,?,'private-browser','pro','product',499,?,?)").run(ref,scope,now,'ORD_'+n)
    if (kind) sql.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(scope,kind,'event-'+n,ref,'PAY_'+n,now,now+200)
    return ref
  }
  const all=()=>sql.prepare('SELECT * FROM shipsite_events').all()
  return {sql,db,add,all}
}
test('ledger and event deliveries remain independent, including on a retry after a reporting outage',async()=>{
  const {sql,db,add,all}=fixture(false)
  const ref=add(1)
  assert.equal(await syncOrderEvents(db,live,'prod',ref),false)
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM waffo_entries').get().n,1)
  sql.exec(events)
  assert.equal(await syncOrderEvents(db,live,'prod'),true)
  await syncOrderEvents(db,live,'prod',ref)
  assert.equal(all().length,1)
  const [e]=all()
  assert.equal(e.name,'purchase')
  assert.equal(e.occurred_at,new Date(now).toISOString())
  assert.equal(e.sid,'')
  assert.ok(!JSON.stringify(e).includes('private-browser'))
  assert.deepEqual(JSON.parse(e.props),{provider:'waffo',mode:'prod',plan_id:'pro',offer_id:'pro',order_id:'ORD_1',payment_id:'PAY_1'})
  sql.close()
})
test('only the correct scope can publish events, tests stay marked and unconfirmed orders never count',async()=>{
  const {sql,db,add,all}=fixture()
  add(1,sandbox)
  add(2,live,null)
  add(3,live,'checkout.completed')
  add(4,'another.com|prod|STO_002')
  await syncOrderEvents(db,live,'prod')
  assert.equal(all().length,0)
  await syncOrderEvents(db,sandbox,'test','ref-1')
  assert.equal(all().length,1)
  assert.equal(JSON.parse(all()[0].props).probe,1)
  assert.equal(JSON.parse(all()[0].props).mode,'test')
  sql.close()
})
test('refund before a purchase, repeated notifications and periodic repair do not duplicate milestones',async()=>{
  const {sql,db,add,all}=fixture()
  const ref=add(1,live,'refund.succeeded')
  await syncOrderEvents(db,live,'prod',ref)
  add(1)
  await Promise.all([1,2,3].map(()=>syncOrderEvents(db,live,'prod',ref)))
  await syncOrderEvents(db,live,'prod')
  assert.deepEqual(all().map(e=>e.name).sort(),['purchase','refund'])
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM waffo_entries').get().n,2)
  sql.close()
})
test('bounded repair catches up without reprocessing the first page',async()=>{
  const {sql,db,add,all}=fixture()
  for(let i=0;i<36;i++)add(i)
  await syncOrderEvents(db,live,'prod')
  assert.equal(all().length,25)
  await syncOrderEvents(db,live,'prod')
  assert.equal(all().length,36)
  sql.close()
})
