const page = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>YouFree 2.0 · Development</title>
<style>
body{margin:0;background:#101629;color:#f2f5ff;font:18px system-ui;min-height:100svh;display:grid;place-items:center}
main{padding:2rem}small{color:#81ecd0;letter-spacing:.12em}h1{font-size:clamp(3rem,10vw,7rem);letter-spacing:-.07em;margin:.2em 0}span{color:#a7b9ff}p{color:#bac5dc}
</style><main><small>● DEVELOPMENT</small><h1>YouFree <span>2.0</span></h1>
<p>The test site is online. App development starts here.</p></main></html>`;

export default {
  fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/health") return Response.json({app:"you2free", environment:"dev"});
    if (path !== "/") return new Response("Not found", {status:404});
    return new Response(page, {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
  }
};
