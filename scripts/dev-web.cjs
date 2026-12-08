'use strict';
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const port = Number(process.env.FAMIPAY_WEB_PORT || 5500);
const backend = new URL(process.env.FAMIPAY_WEB_API_URL || 'https://faminaexpress.onrender.com/api');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid web preview port');
if (backend.protocol !== 'https:' || backend.username || backend.password) throw Error('The backend must use HTTPS without embedded credentials');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.ico':'image/x-icon'};
const server = http.createServer((req,res) => {
 if (!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)) {res.writeHead(421).end();return;}
 let url, file;
 try {url=new URL(req.url,'http://127.0.0.1:'+port);file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));}
 catch {res.writeHead(400).end();return;}
 const publicPreview=url.pathname==='/public-preview.html';
 if(publicPreview)file=path.join(root,'index.html');
 if (url.pathname==='/api' || url.pathname.startsWith('/api/')) {
  const target=new URL(backend);
  target.pathname=backend.pathname.replace(/\/$/,'')+url.pathname.slice(4);
  target.search=url.search;
  const headers={...req.headers,host:target.host};
  delete headers.connection;
  const upstream=https.request(target,{method:req.method,headers},response=>{
   const responseHeaders={...response.headers,'cache-control':'no-store'};
   delete responseHeaders.connection;
   res.writeHead(response.statusCode,responseHeaders);response.pipe(res);
  });
  upstream.setTimeout(150000,()=>upstream.destroy(Error('Backend request timed out')));
  upstream.on('error',()=>{
   if(res.headersSent){res.destroy();return;}
   res.writeHead(503,{'content-type':'application/json','cache-control':'no-store'});
   res.end(JSON.stringify({code:'service_unavailable',message:'The backend could not be reached. Please try again.'}));
  });
  req.on('aborted',()=>upstream.destroy());req.pipe(upstream);return;
 }
 if (url.pathname==='/assets/js/config.js') {
  res.writeHead(200,{'content-type':mime['.js'],'cache-control':'no-store'});
  res.end("window.FAMINA_API_BASE = location.origin + '/api';\n");return;
 }
 // Serve frontend assets only; never expose backend files, credentials or Git data.
 const relative=path.relative(root,file);
 const publicFile=!relative.startsWith('..')&&!path.isAbsolute(relative)&&(
  file.startsWith(path.join(root,'assets')+path.sep)||file.startsWith(path.join(root,'components')+path.sep)||
  (path.dirname(file)===root&&(path.extname(file)==='.html'||['sw.js','manifest.json','manifest.webmanifest','favicon.ico','robots.txt','sitemap.xml'].includes(path.basename(file))))
 );
 if(!publicFile||relative.split(path.sep).some(part=>part.startsWith('.'))){res.writeHead(404).end();return;}
 fs.readFile(file,(error,body)=>{
  if(error){res.writeHead(404).end();return;}
  if(publicPreview){
   let html=body.toString();
   const gate=html.indexOf('const callback =');
   const start=html.lastIndexOf('<script>',gate),end=html.indexOf('</script>',gate);
   if(start<0||end<0){res.writeHead(500).end();return;}
   html=html.slice(0,start)+"<script>document.getElementById('session-restore')?.remove();document.body.style.visibility='';</script>"+html.slice(end+9);
   body=html;
  }
  res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body);
 });
});
server.on('error',error=>{console.error(error.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log('FAMIPAY web: http://127.0.0.1:'+port+'/login.html; API: '+backend.origin));
