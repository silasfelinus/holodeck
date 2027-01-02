import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STUDIO_DEFAULTS, STUDIO_PREFS_KEY, loadStudioPreferences, saveStudioPreferences, studioLevel, studioPreferencesFrom, studioReduced } from './studio-preferences.ts'

test('persists only bounded studio settings across visits, without storing room data',()=>{
 const rows=new Map<string,string>()
 const store={getItem:(key:string)=>rows.get(key)??null,setItem:(key:string,value:string)=>{rows.set(key,value)}}
 const prefs=studioPreferencesFrom({volume:37.2,muted:true,motion:'reduced',largerText:true,highContrast:true,wallColor:'#ab23cd',room:'discard'})
 assert.ok(saveStudioPreferences(store,prefs))
 assert.equal(rows.size,1)
 assert.equal(rows.get(STUDIO_PREFS_KEY)?.includes('room'),false)
 assert.deepEqual(loadStudioPreferences(store),{volume:37,muted:true,motion:'reduced',largerText:true,highContrast:true,wallColor:'#AB23CD'})
 assert.equal(studioLevel(prefs),0)
 assert.equal(studioLevel({...prefs,muted:false}),.37)
})

test('clears malformed, oversized, unavailable and mistyped settings safely',()=>{
 const fail={getItem:()=>{throw Error('denied')},setItem:()=>{throw Error('denied')}}
 assert.deepEqual(loadStudioPreferences(fail),STUDIO_DEFAULTS)
 assert.deepEqual(loadStudioPreferences({getItem:()=>'-'.repeat(401),setItem(){}}),STUDIO_DEFAULTS)
 assert.equal(saveStudioPreferences(fail,{...STUDIO_DEFAULTS}),false)
 assert.equal(saveStudioPreferences(undefined,{...STUDIO_DEFAULTS}),false)
 assert.deepEqual(studioPreferencesFrom({volume:'0',muted:'true',motion:'odd',largerText:1,highContrast:'true'}),STUDIO_DEFAULTS)
 assert.equal(studioPreferencesFrom({volume:200}).volume,100)
 assert.equal(studioPreferencesFrom({volume:-1}).volume,0)
})

test('explicit motion overrides affect only the opt-in effects policy',()=>{
 assert.equal(studioReduced({...STUDIO_DEFAULTS},true),true)
 assert.equal(studioReduced({...STUDIO_DEFAULTS},false),false)
 assert.equal(studioReduced({...STUDIO_DEFAULTS,motion:'reduced'},false),true)
 assert.equal(studioReduced({...STUDIO_DEFAULTS,motion:'standard'},true),false)
})

test('validates wall RGB and migrates old settings to the original plaster',()=>{
  assert.equal(studioPreferencesFrom({volume:12}).wallColor,STUDIO_DEFAULTS.wallColor)
  for(const wallColor of ['transparent','#123','#abcdef66','url(x)',null,22]){
    assert.equal(studioPreferencesFrom({wallColor}).wallColor,STUDIO_DEFAULTS.wallColor)
  }
})
