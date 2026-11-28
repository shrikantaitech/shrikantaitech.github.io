# DentalDesk Auto: setup (WhatsApp Cloud API + n8n)

## 1. Number (most important)
Use a FRESH number that has never had WhatsApp or WhatsApp Business app on it.
The clinic's everyday number cannot be used, because it already has WhatsApp.
It must receive an OTP by SMS or voice call (new SIM or landline).

## 2. Meta
Meta Business account, verification, WhatsApp Business Account, add the fresh number, set display name.
Create 3 Utility templates (en, mr, hi), for example `recall_reminder_en`:
"Hello {{1}}, a reminder from {{2}} about your {{3}}. Reply YES to book a visit or STOP to stop reminders."
Quick-reply buttons: Book visit / Stop.

## 3. n8n webhook contract (path /webhook/dentaldesk, allowed origin https://shrikantaitech.github.io)
- POST {type:"ping"} -> 200 {"ok":true}
- POST {type:"sync", clinic, settings:{bookingLink,clinicPhone,steps:[0,3,7],sendHour}, patients:[{id,name,phone,treatment,lang,lastVisit,months,value}]} -> store, 200 {"ok":true}
- GET ?action=status -> {"patients":[{"id","status":"queued|sent|delivered|read|replied|booked|optout","step":0-9}]}
- Meta webhook (separate path): GET = verify token, POST = delivery status + inbound replies.
  YES -> send booking reply and alert clinic; STOP -> set optout and send no more.
Keep the Meta access token only inside n8n credentials.

## 4. Privacy page
Add: when Auto is switched on, name, phone and treatment of ticked patients are sent to the clinic's own automation server.
