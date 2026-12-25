---
layout: page
title: Experimenting with Synthetic Aperture Radar
description: building and testing a handheld radar at MIT Lincoln Laboratory's LLRISE program
img: assets/img/radar/PXL_20240724_022544293.NIGHT.jpg
importance: 80
category:
related_publications: false
---



In summer 2024, before my senior year of high school, I attended [LLRISE](https://www.ll.mit.edu/outreach/llrise), a two-week radar workshop run by MIT Lincoln Laboratory for 26 students. [Chloe Zabounidis](https://www.linkedin.com/in/chloe-zabounidis/) and I built a synthetic aperture radar. With [Rony Korab](https://www.linkedin.com/in/rony-korab/) and [Soledad Quainoo](https://www.linkedin.com/in/soledad-quainoo-0a6a1331a/), we then came up with experiments to determine its capabilities. We presented our findings to Lincoln Labs staff.


This is a radar image we captured laid over a screenshot from Google Earth. The circled bright spots line up with a tree and two poles. We made it by sliding our radar along a line.


<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="eager" path="assets/img/radar/from_slides/overlay.jpg" alt="Radar image laid over a satellite view of a road, with a tree and two poles circled where the radar saw them" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    Radar data over satellite imagery from Google Earth
</div>



We soldered and assembled the radar ourselves, based on a reference design made by Lincoln Labs.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/soldering.jpg" alt="Two students in safety glasses inspecting a small green circuit board" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    Putting the radar together
</div>

## How SAR works

A bigger antenna tends to capture a sharper image, but our radar is fairly small. Synthetic aperture radar helps alleviate that limitation by moving a small radar and combining the measurements as if they came from one large radar. We took a reading every inch for 60 steps, or about five feet.

<div class="row justify-content-sm-center">
    <div class="col-sm-8 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/image17.jpg" alt="Hands holding a red radar unit upright against a yellow tape measure" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    We moved the radar one inch along the tape at 1 Hz
</div>

From a single reading, the radar can capture how far away an object is, but it can't determine the direction of the object. To synthesize this data, readings get smeared across an arc of every place the object could be. With all 60 readings added up, higher intensity areas represent overlap where objects are.

<div class="row">
    <div class="col-6 col-md-3 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/image9.png" alt="Smooth colored rings spreading out from the radar" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
    <div class="col-6 col-md-3 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/image45.png" alt="Rings starting to break up into shorter arcs" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
    <div class="col-6 col-md-3 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/image12.png" alt="Arcs separating further into patches" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
    <div class="col-6 col-md-3 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/image22.png" alt="Many small separate bright spots" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    As more readings are added, objects become clearer
</div>

Our radar used a bandwidth of 300 MHz, which results in a maximum range resolution of about 0.5 meters. This resolution means that things like metal poles show up as larger blobs.

## Spotting a Retroreflector 

We scanned the plaza below a balcony at MIT's Stratton Student Center twice--once as a control and again with a retroreflector we made out of cardboard and foil. It bounces radar waves back toward where they came from, so it should look much brighter than its size might suggest.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/reflector-build.jpg" alt="Teammates holding and taping three triangles of cardboard into a corner" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/reflector-foil.jpg" alt="Finished foil-covered pyramid sitting on a plaza at night" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    Making the reflector
</div>

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/reflectorvisual.jpg" alt="Two night photos of a plaza from a balcony, the second with a foil pyramid circled in pink" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    The plaza without and with the reflector (circled in pink)
</div>

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/reflectordata.jpg" alt="Two radar images of the plaza, the second with a strong red spot circled in pink" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    The matching radar images without and with the reflector (the red object)
</div>

The retroreflector clearly did its job. It is the brightest spot in the second image, about 11 meters out.

## Shielding

Similar to the retroreflector test, we scanned an empty field at night as a control and then scanned it again with me sitting in it. Then, we put a large plastic trash can between me and the radar. We expected the can to reflect most of the signal and hide me.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/radar-trash-can.jpg" alt="Radar glowing green on a cardboard box in a dark field, with a trash can in the distance" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/image36.jpg" alt="Wilson smiling at the camera while sitting in a dark field, with teammates in the distance" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    The radar facing the trash can, and me as the target
</div>

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/image51.png" alt="Radar image with a faint return circled at about 7.5 meters" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/from_slides/image29.png" alt="Radar image with a strong return circled at about 4.5 meters" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>
<div class="caption">
    Just me in the first image, and me behind the trash can in the second image
</div>

On my own, I show up at about 7.5 meters. With the trash can in the way, there's a much stronger return at about 4.5 meters, but there is no clear sign of me behind the trash can. We never scanned the trash can by itself, so we can't say how much of that second image is the can and how much is me. Getting that sort of control would be valuable.

## Movement

We also compared people walking quickly and slowly in front of the radar, expecting faster movement to look weaker. We also had cars driving by in the background. SAR assumes the scene doesn't change while the radar moves, which was not the case in this experiment. This meant that it was hard to separate one kind of motion from the other here. Faster movement didn't end up looking dramatically different.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        <video controls muted playsinline class="img-fluid rounded z-depth-1" preload="none" poster="{{ '/assets/img/radar/live-range-poster.jpg' | relative_url }}">
            <source src="{{ '/assets/img/radar/live-range.mp4' | relative_url }}" type="video/mp4">
            Your browser does not support the video tag.
        </video>
    </div>
</div>
<div class="caption">
    Radar data synced with the scene we were scanning
</div>

## Reflection (not the retroreflector type)

With our small radar and the tape measure, we could capture images that aligned with photos and satellite imagery. The retroreflector stood out in the tests it was involved in, and I was able to hide behind the trash can. The movement test was generally inconclusive. More controls for most of our experiments would help us draw stronger conclusions.

LLRISE has been a huge influence on me. I'm now studying electrical engineering at Rice, and I've used what I learned about RF as a foundation to build on with [Rice Eclipse](https://eclipse.rice.edu/), at RTX BBN, and in EE classes.

<div class="row justify-content-sm-center">
    <div class="col-sm-8 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/radar/DSC00849.jpg" alt="Wilson holding a cardboard corner reflector beside the LLRISE 2024 banner, with a teammate on the other side" class="img-fluid rounded z-depth-1" zoomable=true %}
    </div>
</div>

Thank you to [Chiamaka Porter](https://www.linkedin.com/in/chiamaka-porter-b5b3a0a9/) and [Daphne Maldonado](https://www.linkedin.com/in/daphne-maldonado-7827371b3/) for making LLRISE possible, and to [Zac Chance](https://www.linkedin.com/in/zac-chance/), [Billy Maurer](https://www.linkedin.com/in/billy-maurer-5bbab5321/), Kate Dobson, and everyone at the Lincoln Laboratory for their support.