# Run with a signed-in test nonmember and MAP_TEST_INVITE_CODE for a two-member map.
# Session credentials stay in the sandbox auth helper, never in this file.
import asyncio
import os
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=30000)
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(headless=True)
  c=await signed_in_context(b,viewport={'width':1280,'height':1800});p=await c.new_page();p.set_default_timeout(30000)
  await p.goto('http://localhost:8080/map')
  await p.get_by_role('button',name='Join with a code').click()
  await p.get_by_label('Invite code').fill(os.environ['MAP_TEST_INVITE_CODE'])
  await p.get_by_label('Your one-letter name').fill('Z')
  await p.get_by_role('button',name='Join',exact=True).click()
  await expect(p.get_by_role('alert')).to_have_text('That map already has two people.')
  # A malicious client can call the data API directly. RLS must still hide every other map's rows.
  result=await p.evaluate("""async()=>{const {supabase}=await import('/src/integrations/supabase/client.ts');const r=await supabase.from('places').select('id');return {count:r.data?.length,error:r.error?.message}}""")
  assert result.get('error') is None and result['count']==0,result
  await p.screenshot(path='/tmp/browser/map-permissions.png')
  print('PASS third member rejected; nonmember cannot read places')
  await b.close()
asyncio.run(main())
