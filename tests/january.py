"""Offline integration. Every browser request is fulfilled from this checkout or blocked."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import mimetypes
public = Path(__file__).resolve().parents[1]/'public'
fixture = """
export function createClient(){
 const operator=window.actor,admin=operator==='Sam';
 const board={operator,
 actions:[{task:'03',department:'Commercial fit',lead:'Neil',objective:'Review first group',revision:2,value:4,metric:'Pending',detail:'Check sources'},{task:'01',department:'Joint review',lead:'Sam + Neil',revision:4,value:0,metric:'Blocked'}],
 cases:[{firm:'x',reg:'00000000',name:'Example <script> Ltd',cohort:'A',gate:'Held',owner:'Neil',revision:7,validation:{role:'Operations',source:'javascript:evil()',support:'https://example.org'}}],
 facts:[{id:'f',firm:'x',kind:'Contract',proof:'Unconfirmed',status:'Pending'}],
 notes:[{id:'d',firm:'x',method:'Meet',body:{summary:'Check <script> figures'},state:'Draft',revision:8}]};
 window.log=[];
 return {auth:{getSession:async()=>({data:{session:{user:{id:'fixture'}}}}),onAuthStateChange:f=>window.revoke=()=>f('SIGNED_OUT',null)},
  rpc:async(name,{action_name,arg})=>{
   if(name==='aurel_trade_work'&&action_name==='list')return {data:{items:[],admin,operator}};
   if(name!=='aurel_january_review')throw Error('Unexpected service');
   window.log.push(arg);
   if(arg.cmd==='trial')return {data:{stats:{firms:0,frozen:0,cards:0,scored:0,audited:0}}};
   if(arg.cmd==='board')return window.denied?{error:{message:'private'}}:{data:board};
   return {data:{ok:true}};
  }};
}
"""
def mock(route):
    url=urlsplit(route.request.url)
    if url.hostname=='esm.sh' and url.path.startswith('/@supabase/'):
        route.fulfill(content_type='text/javascript',body=fixture,headers={'Access-Control-Allow-Origin':'*'})
    elif url.hostname=='fixture.invalid' and url.path=='/config.js':
        route.fulfill(content_type='text/javascript',body="window.AUREL_CONFIG={supabaseUrl:'https://fixture.supabase.co',supabaseAnonKey:'offline'}")
    elif url.hostname=='fixture.invalid' and (file:=public/url.path.lstrip('/')).is_file() and file.resolve().parent==public:
        route.fulfill(content_type=mimetypes.guess_type(file)[0],body=file.read_bytes())
    else:
        route.abort()
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--no-sandbox'])
    for actor in ('Sam','Neil'):
        page=browser.new_page(viewport={'width':1280 if actor=='Sam' else 390,'height':840},service_workers='block')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.set_default_timeout(2500)
        page.route('**/*',mock)
        page.add_init_script("window.actor='"+actor+"'")
        page.goto('https://fixture.invalid/index.html#january')
        root=page.locator('#ops-root')
        root.get_by_text('Readiness review').wait_for()
        assert root.locator('form').count()==(1 if actor=='Sam' else 2)
        assert root.get_by_text('Comparison').count()==int(actor=='Sam')
        def decide(title,choice,cmd):
            form=root.locator('details').filter(has_text=title).first
            form.locator('summary').click()
            form.locator('select').select_option(choice)
            form.locator('textarea').fill('Example reason for review')
            form.locator('button').click()
            page.wait_for_function('cmd=>window.log.some(x=>x.cmd===cmd)',arg=cmd)
        decide('Review check','Reviewed','decide')
        if actor=='Sam':
            root.get_by_text('Comparison',exact=True).click()
            root.get_by_text('No eligible comparison is available yet.').wait_for()
        root.get_by_role('button',name='Firms',exact=True).click()
        root.locator('[data-group]').select_option('A')
        root.locator('[data-firm]').select_option('x')
        assert root.locator('script, a[href^="javascript:"]').count()==0
        assert page.evaluate('document.body.scrollWidth<=window.innerWidth')
        decide('Review company','Park','case')
        decide('Review evidence','Rejected','fact')
        assert root.get_by_text('Review note for internal use').count()==int(actor=='Sam')
        if actor=='Sam':
            decide('Review note','Approved','note_review')
        root.locator('[data-conversation]').click()
        root.locator('[data-v=method]').select_option('Telephone')
        root.locator('[data-v=basis]').fill('Synthetic example permissions')
        root.locator('[data-v=notice]').check()
        assert root.locator('[data-v=record]').is_disabled()
        assert root.locator('[data-v=summary]').is_disabled()
        root.locator('[data-v=consent]').check()
        root.locator('[data-v=summary]').fill('Example summary')
        root.locator('[data-v=reviewed]').check()
        root.locator('[data-v=save]').click()
        root.get_by_text('Draft saved for human review. Nothing was sent.').wait_for()
        assert page.evaluate("log.at(-1).cmd==='note' && log.at(-1).firm==='x' && log.at(-1).method==='Telephone' && log.at(-1).permitted && log.at(-1).reviewed && log.at(-1).mode==='manual'")
        root.locator('[data-reload]').click()
        root.locator('[data-conversation]').wait_for()
        page.evaluate('window.denied=true')
        root.locator('[data-reload]').click()
        root.get_by_text('January review unavailable').wait_for()
        assert 'Example' not in root.inner_text()
        assert not errors,errors
        print(actor,'passed',page.evaluate('log.map(x=>x.cmd)'))
        page.close()
    browser.close()
