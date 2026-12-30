'use strict';
// Pin a single approved WSS host. Never put credentials in static site code.
const fs=require('node:fs');
const path=require('node:path');
const file=path.resolve(__dirname,'../../../dentaldesk/index.html');
const host=process.argv[2];
if(!host || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host)) throw Error('Provide a bare DNS hostname');
const html=fs.readFileSync(file,'utf8');
if(!html.includes("connect-src 'self';") || html.includes('name="aditi-bridge"')) throw Error('Review existing CSP or bridge configuration');
fs.writeFileSync(file,html.replace("connect-src 'self';","connect-src 'self' wss://"+host+";")
  .replace('</head>','<meta name="aditi-bridge" content="wss://'+host+'/desk">\n</head>'));
