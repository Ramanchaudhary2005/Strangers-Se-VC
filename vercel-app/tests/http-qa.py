# Run only against a disposable local database, never production.
import urllib.request,json,urllib.error,sys
origin=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3196'
assert origin.startswith('http://localhost:')
def rq(path,body=None,cookie=None,extra=None):
 h={'Origin':origin,'Content-Type':'application/json'}
 if cookie:h['Cookie']=cookie
 if extra:h.update(extra)
 r=urllib.request.Request(origin+path,data=json.dumps(body).encode() if body is not None else None,headers=h)
 try:a=urllib.request.urlopen(r)
 except urllib.error.HTTPError as e:a=e
 b=a.read().decode()
 return a.status,b,a.headers.get('set-cookie')
for path in ['/','/chat','/main.js','/moderation','/privacy-policy','/api/guest','/api/moderation','/api/guest-review']:
 status,b,c=rq(path);print(path,status);assert status==(403 if path in ['/api/moderation','/api/guest-review'] else 200)
assert '/chat' in rq('/main.js')[1] and 'chatgpt.site' not in rq('/main.js')[1]
assert rq('/api/session',{'action':'join','adult':True,'mode':'text','lang':'Any'})[0]==401
assert rq('/api/moderation',extra={'oai-authenticated-user-id':'admin','oai-authenticated-user-email':'moderator@example.test'})[0]==403
s,b,c=rq('/api/guest',{'action':'request','adult':True});assert s==200,(s,b);guest=c.split(';')[0];assert json.loads(b)['status']=='pending'
assert rq('/api/session',{'action':'join','adult':True,'mode':'text','lang':'Any'},guest)[0]==401
assert rq('/api/guest-review',{'id':'x','action':'approve','verifiedAdult':True},guest)[0]==403
s,b,c=rq('/api/owner',{'action':'login','key':format(17,'064x')});assert s==200,(s,b);owner=c.split(';')[0]
s,b,c=rq('/api/guest-review',cookie=owner);assert s==200,(s,b)
gid=json.loads(b)['grants'][0]['id']
assert rq('/api/guest-review',{'id':gid,'action':'approve','verifiedAdult':False},owner)[0]==400
assert rq('/api/guest-review',{'id':gid,'action':'approve','verifiedAdult':True},owner)[0]==200
assert rq('/api/session',{'action':'join','adult':True,'mode':'text','lang':'Any'},guest)[0]==200
assert rq('/api/guest-review',{'id':gid,'action':'revoke'},owner)[0]==200
assert rq('/api/session',{'action':'join','adult':True,'mode':'text','lang':'Any'},guest)[0]==401
print('HTTP flow verified.')
