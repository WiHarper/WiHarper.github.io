---
layout: page
title: Smart NFC Holiday Cards and Greeting System
description: adapting my light-up business card for the holidays and making a custom greeting page
img: assets/img/holidaycard/stack.jpg
importance: 46
category:
related_publications: false
published: true
---

*A holiday-themed follow-up to my [NFC-powered business card](https://wlsn.ee/nfc), supported by NextPCB. Featured by [Hackster.io](https://www.hackster.io/news/all-i-want-for-christmas-is-a-pcb-d7b8496ed9f5).*


<div class="row justify-content-sm-center">
    <div class="col-sm mt-3 mt-md-0">
        <video 
            controls 
            playsinline 
            class="img-fluid rounded z-depth-1"
            preload="metadata"
            poster="{{ '/assets/img/holidaycard/video_still.png' | relative_url }}">
            <source src="{{ '/assets/img/holidaycard/video.mp4' | relative_url }}" type="video/mp4">
            Your browser does not support the video tag.
        </video>
    </div> 
</div>

<br>


Like my business card--and like most greeting cards--my holiday greeting card doesn't have a battery. But when you tap it to a phone, the Christmas-y lights around the perimeter twinkle, and so does the star at the top of the Christmas tree. 


After [NextPCB](https://www.nextpcb.com/) learned about my NFC business card, they reached out to collaborate on a holiday version. They covered fabrication and assembly, and their quick work got the cards here in time for Christmas. Big thanks to the NextPCB team for sponsoring this project. All design files have been added to the [original repo](https://github.com/WiHarper/nfc-card).

---

## Hardware

The circuit is almost identical to the original card, so I'll stick to what changed:
- I moved the status LED to the Christmas tree's star and switched it to be yellow.
- I removed the UPDI protection diode. None of the original cards had issues with static electricity, and the exposed antenna is a more likely entry point anyway.

Naturally, I updated the silkscreen to include a holiday message:

<div class="row mt-5">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/holidaycard/f_sl.png" alt="Render of the card front: white Christmas tree with a star LED, &quot;Happy Holidays! From Wilson Harper&quot;, and LEDs around the antenna border" title="Front design" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/holidaycard/b_sl.png" alt="Render of the card back: trace outlines, a block diagram of the NTAG I2C Plus, ATtiny816, MOSFET and LED matrix, and a &quot;Supported by NextPCB&quot; logo" title="Back design" class="img-fluid rounded z-depth-1" %}
    </div>
</div>


NextPCB made a batch of ten. The silkscreen is spot-on, the ENIG finish looks sick, and all ten work perfectly.

<div class="row justify-content-sm-center">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/holidaycard/stack.jpg" alt="A single holiday card on a wooden table, showing the Christmas tree, gold antenna traces and LEDs" title="Holiday card" class="img-fluid rounded z-depth-1" %}
    </div>
</div>

---

## Christmas Lights

The firmware is a modified version of the original code. It cycles through three Christmas-themed modes:

1. Twinkle: LEDs fade in and out at random speeds
2. Flash: odd and even LEDs alternate state, with a fade transition
3. Chase: every fifth LED lights up and snakes around the perimeter 

And the star twinkles like an incandescent bulb! 

Like the business card, there's an easter egg that starts after ten seconds. Let me know if you find it.

---

## Greeting Page

My business card sends phones a link to [connect.wilsonharper.net](https://connect.wilsonharper.net), and I can point that subdomain anywhere I'd like. For these holiday cards, I wanted to do something a little more personalized. Using Base64 encoding and my link shortener, each holiday card sends friends to a a personalized greeting page. The name and note are encoded into the link, after the `h#`. I can include any Unicode character and new lines, and none of the message is revealed until someone goes to the page itself. Because the message is just in the URL, I'm able to use a simple static HTML page to decode it and avoid any backend work. 


Here's an example link: [https://wlsn.ee/h#V2Vic2l0ZSBWaWV3ZXIKSGVsbG8gdGhlcmUh](https://wlsn.ee/h#V2Vic2l0ZSBWaWV3ZXIKSGVsbG8gdGhlcmUh)
{: style="overflow-wrap: anywhere;"}

<div class="row justify-content-sm-center">
    <div class="col-sm-6 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/holidaycard/hellowebsite.png" alt="Greeting page reading &quot;Happy Holidays, Website Viewer!&quot; and &quot;Hello there!&quot; over a navy background with falling snow" title="Example greeting" class="img-fluid rounded z-depth-1" %}
    </div>
</div>

With some help from Claude Code, I made a tool on my website that makes it easy to generate these encoded links--in fact, it uses the Web NFC API to write to the card directly in Chrome on Android. With it, I can quickly personalize cards before I give them out.

<div class="row justify-content-sm-center">
    <div class="col-sm-6 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/holidaycard/greetingspage.png" alt="Holiday Card Link Tool page with Name and Note fields, the generated link, and Write to card, Copy link and Preview buttons" title="Card link tool" class="img-fluid rounded z-depth-1" %}
    </div>
</div>

As with the original, iPhones don't power the card long enough for it to light up, but they still get the custom greeting link.

---

## Wrap-Up

I've really enjoyed this project. I got to relax a bit and focus on aesthetics and user experience, since I knew the PCB itself was good to go. Passing the cards out has been a blast, and peoples' reactions to the customized greeting are super fun to see. 

<div class="row justify-content-sm-center">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/holidaycard/hero.jpg" alt="A single holiday card on a wooden table, showing the Christmas tree, gold antenna traces and LEDs" title="Holiday card" class="img-fluid rounded z-depth-1" %}
    </div>
</div>

