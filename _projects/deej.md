---
layout: page
title: Hardware Audio Control for Windows Apps
description: a six-slider volume mixer I've used daily since high school
img: assets/img/deej/PXL_20240421_034149214.PORTRAIT.jpg
importance: 100
category:
related_publications: false
---

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="eager" path="assets/img/deej/PXL_20240421_034149214.PORTRAIT.jpg" alt="Finished mixer with six sliders and five buttons on a desk" title=" " class="img-fluid rounded z-depth-1" %}
    </div>
</div>


I built this volume mixer to more easily control how loud different applications are on my PC. The [CAD](https://github.com/WiHarper/deej/tree/master/hardware) and manufacturing are all custom. The software is [a fork](https://github.com/WiHarper/deej) of the open-source [deej](https://github.com/omriharel/deej) project. I've used it nearly every day for years.

The default Windows mixer is functional, but it takes time to right-click on the speaker icon, open the mixer, and adjust a specific application. This project turns all of those steps into sliders I can easily move up and down. With it, independently adjusting the volume of, say, Firefox, Spotify, and a video game is easy. The buttons on top go to specific shortcuts my keyboard doesn't have.


## Hardware

The final deej hardware is a combination of a 3D printed body and a top, bottom, and icon panel made from laser-cut wood. I also made a prototype that was completely PLA:


<div class="row justify-content-center">
    <div class="col-sm-8 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/deej/prototype.jpg" alt="Orange 3D printed prototype with four sliders and one keycap fitted" class="img-fluid rounded z-depth-1" %}
    </div>
</div>

This prototype looked janky (not to mention the absurd levels of warping), which is why I switched to a mixture of materials. The final body is printed in black PLA. I laser-engraved the icon panel, and it's held in with a bit of superglue. The end result looks pretty good, and all CAD files are in the [repo](https://github.com/WiHarper/deej).



<div class="row mt-5">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/deej/Screenshot 2026-01-07 195208.jpg" alt="CAD render of mixer case with a sloped top" title=" " class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/deej/Screenshot 2026-01-07 195311.jpg" alt="CAD render of mixer case with an engraved icon panel" title=" " class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/deej/Screenshot 2026-01-07 195327.jpg" alt="CAD render of mixer top with six slider slots" title=" " class="img-fluid rounded z-depth-1" %}
    </div>
</div>


I went with six 10k sliding potentiometers and five buttons. An Arduino Micro with USB-C reads all the inputs. The soldering was a little tight and the wiring is cramped, but it has held up. I added rubber feet and hot-glued pennies at the bottom to help reduce sliding on my desk.

<div class="row mt-5">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/deej/PXL_20240421_021039763.jpg" alt="Close view of Arduino board with yellow wires soldered on" title=" " class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/deej/PXL_20240421_012837645.jpg" alt="Open mixer case showing slider potentiometers and wiring" title=" " class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/deej/PXL_20240421_020515696.jpg" alt="Board on a helping-hand stand beside a solder spool" title=" " class="img-fluid rounded z-depth-1" %}
    </div>
</div>


## Software

The Arduino streams data over COM, and the PC app translates it into actions. My custom fork adds a few things:
- Button support: The five buttons at the top map to F13-F17 key presses, which are detectable by most applications.
- A volume curve: Volume is not perceived linearly, and this feature allows me to tune the deej to feel more linear.
- Automatic reconnection: I use a laptop, and hibernation and docking/undocking all caused it to disconnect. It now reconnects within seconds.

The sliders, in order, control:
- Overall volume
- Firefox/Chrome volume
- Spotify volume
- Discord/Zoom volume
- Game volume
- System volume

The buttons control audio output and microphone status. 

## How I Use It Now

I've used this deej practically every day since my junior year of high school. It has had zero hardware issues and very few software issues. I made it shortly after I switched to Firefox, and I'm glad it was after--all the volume icons still match. 

I almost didn't make this project because I thought it would be gimmicky and I wasn't sure if I would keep using it long-term. I'm glad I went ahead and made it, though. 