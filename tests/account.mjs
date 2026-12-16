// Needs email login switched on (and "Confirm email" off) in the Supabase project under test.
// Guest and account check in real browsers: KEY=publishable node tests/account.mjs URL EMAIL1 EMAIL2 PASSWORD [screenshots] [EMAIL3]
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { chromium } = createRequire(new URL('../web/package.json', import.meta.url))('playwright')
const [url, one, two, password, shots, three] = process.argv.slice(2)
const browser = await chromium.launch()
const open = async (size = { width: 1440, height: 810 }) => {
  const page = await (await browser.newContext({ viewport: size })).newPage()
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
  page.asked = []
  page.on('request', (r) => /supabase/.test(r.url()) && page.asked.push(r.url()))
  await page.goto(url)
  await page.locator('.account-button').waitFor()
  return page
}
const snap = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` })
const press = (page, name) => page.getByRole('button', { name, exact: true }).first().evaluate((e) => e.click())
const login = async (page, email) => {
  await page.locator('.account-button').evaluate((e) => e.click())
  await press(page, 'I have an account')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await press(page, 'Log in')
  await page.locator('dialog.account').waitFor({ state: 'detached', timeout: 15000 })
}
const shelf = async (page, count) => {
  await press(page, 'My creatures')
  await page.locator('.g-head p').getByText(count).waitFor({ timeout: 20000 })
}
// Puts a racer with a small 3D file on the shelf in use, as a finished game does.
const seed = (page, name, id) =>
  page.evaluate(
    async ([name, id]) => {
      const creature = { ...(await (await fetch('/fixtures/rivals-lake.json')).json())[0], id }
      const db = await new Promise((ok, no) => {
        const r = indexedDB.open(name, 1)
        r.onupgradeneeded = () => r.result.createObjectStore('creatures', { keyPath: 'id' })
        r.onsuccess = () => ok(r.result)
        r.onerror = no
      })
      await new Promise((ok) => {
        const t = db.transaction('creatures', 'readwrite')
        t.objectStore('creatures').put({ id, creature, extra: {}, saved: Date.now(), unsent: true, glb: new Blob(['glTF-test']),
          results: [{ track: 'lake', time: 21.5, place: 1, at: Date.now() }] })
        t.oncomplete = ok
      })
      db.close()
    },
    [name, id],
  )

// 1. A guest plays without any request to the account service.
const guest = await open()
await snap(guest, 'title')
await press(guest, 'Play')
const text = async () => (await guest.locator('.riddle p').innerText()).trim()
const ground = async () => (await guest.locator('.terrain-hint b').allInnerTexts()).join()
await guest.locator('.riddle').waitFor()
let [was, land] = [await text(), await ground()]
for (let i = 0; i < 8; i++) {
  await press(guest, 'Shuffle riddle')
  await guest.waitForTimeout(60)
  assert.equal(await ground(), land, 'new words keep the terrain')
  const now = await guest.locator('.riddle p').evaluate((e) => e.textContent)
  assert.notEqual(now, was)
  was = now
}
for (let i = 0; i < 8; i++) {
  await press(guest, 'Shuffle terrain')
  await guest.waitForTimeout(60)
  assert.notEqual(await ground(), land, 'the terrain changes')
  land = await ground()
}
await guest.waitForTimeout(3500)
await snap(guest, 'riddle')
assert.deepEqual(guest.asked, [], 'a guest sends nothing to the account service')
console.log('guest and shuffles ok')

// 2. The form explains a wrong password.
const a = await open()
await a.locator('.account-button').evaluate((e) => e.click())
await a.waitForTimeout(500)
await snap(a, 'signup')
await press(a, 'I have an account')
await a.getByLabel('Email').fill(one)
await a.getByLabel('Password').fill('wrong-password')
await press(a, 'Log in')
await a.getByText('do not match').waitFor({ timeout: 15000 })
await a.keyboard.press('Escape')
await a.locator('dialog.account').waitFor({ state: 'detached' })

// 3. A racer saved by one player reaches their other device, with history and 3D file.
await login(a, one)
const id = await a.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('-auth-token'))[1]).user.id)
await a.evaluate(() => indexedDB.databases())
await seed(a, 'doodle-derby-gallery-' + id, 'test-racer')
await a.reload()
await shelf(a, '1 on the shelf, saved to your account')
await a.waitForTimeout(4000)
const b = await open()
await login(b, one)
await shelf(b, '1 on the shelf, saved to your account')
const copy = await b.evaluate(async (name) => {
  const db = await new Promise((ok) => (indexedDB.open(name).onsuccess = (e) => ok(e.target.result)))
  const x = await new Promise((ok) => (db.transaction('creatures').objectStore('creatures').get('test-racer').onsuccess = (e) => ok(e.target.result)))
  db.close()
  return { time: x.results[0].time, glb: await x.glb?.text(), doodle: x.creature.doodle.length }
}, 'doodle-derby-gallery-' + id)
assert.equal(copy.time, 21.5)
assert.equal(copy.glb, 'glTF-test')
assert.ok(copy.doodle > 100)
await b.waitForTimeout(1500)
await snap(b, 'shelf')
console.log('second device ok')

// 4. Another player sees nothing of it, through the game or directly.
const c = await open()
await login(c, two)
await shelf(c, 'Guests on the shelf')
const direct = async (page, path, init = {}) => {
  const key = await page.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('-auth-token'))[1]).access_token)
  const call = a.asked.find((u) => u.includes('/rest/'))
  return fetch(new URL(path, call), { ...init, headers: { apikey: process.env.KEY, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' } })
}
assert.deepEqual(await (await direct(c, '/rest/v1/creatures?select=id')).json(), [])
assert.equal((await direct(c, '/rest/v1/creatures', { method: 'POST', body: JSON.stringify({ user_id: id, id: 'x', data: {} }) })).status, 403)
assert.notEqual((await direct(c, `/storage/v1/object/authenticated/clay/${id}/test-racer.glb`)).status, 200)
assert.equal((await direct(a, `/storage/v1/object/authenticated/clay/${id}/test-racer.glb`)).status, 200)
console.log('privacy ok')

// 5. Logging out returns to the guest shelf and clears the player's copy.
await b.reload()
await b.locator('.account-button', { hasText: 'Holly' }).waitFor()
await b.locator('.account-button').evaluate((e) => e.click())
await snap(b, 'player')
await press(b, 'Log out')
await b.locator('.account-button', { hasText: 'Sign up' }).waitFor({ timeout: 15000 })
await b.waitForTimeout(500)
assert.ok(!(await b.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).some((n) => n.includes('gallery-')))
const phone = await open({ width: 390, height: 780 })
await snap(phone, 'phone-title')
await phone.locator('.account-button').evaluate((e) => e.click())
await phone.waitForTimeout(400)
await snap(phone, 'phone-signup')
await phone.keyboard.press('Escape')
await press(phone, 'Play')
await phone.waitForTimeout(4500)
await snap(phone, 'phone-riddle')
console.log('logout ok')

// 6. Google: hidden until switched on, then leaves for Google and returns with the guest's creatures.
if (three) {
  const api = new URL(a.asked[0]).origin
  const setting = (page, google) =>
    page.route('**/auth/v1/settings', (r) => r.fulfill({ json: { external: { google } }, headers: { 'access-control-allow-origin': '*' } }))
  const off = await open()
  await setting(off, false)
  await off.locator('.account-button').evaluate((e) => e.click())
  await off.waitForTimeout(1500)
  assert.equal(await off.getByText('Continue with Google').count(), 0)
  const g = await open()
  await setting(g, true)
  let asked = ''
  await g.route('**/auth/v1/authorize**', (r) => ((asked = r.request().url()), r.fulfill({ body: 'Google' })))
  await seed(g, 'doodle-derby-gallery', 'guest-racer')
  await g.locator('.account-button').evaluate((e) => e.click())
  await g.getByText('Bring the creature').waitFor()
  await g.getByText('Continue with Google').waitFor()
  await snap(g, 'google')
  await press(g, 'Continue with Google')
  await g.waitForURL('**/authorize**')
  const sent = new URL(asked).searchParams
  assert.equal(sent.get('provider'), 'google')
  assert.equal(new URL(sent.get('redirect_to')).origin, new URL(url).origin)
  // Google's answer, with a real session of a test player.
  const t = await (await fetch(api + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: process.env.KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: three, password }) })).json()
  await g.goto(`${url}#access_token=${t.access_token}&refresh_token=${t.refresh_token}&expires_in=3600&token_type=bearer`)
  await g.locator('.account-button', { hasText: 'Noel' }).waitFor({ timeout: 15000 })
  assert.ok(!g.url().includes('access_token'))
  await g.waitForTimeout(4000)
  const elsewhere = await open()
  await login(elsewhere, three)
  await shelf(elsewhere, '1 on the shelf, saved to your account')
  console.log('google ok')
}
await browser.close()
