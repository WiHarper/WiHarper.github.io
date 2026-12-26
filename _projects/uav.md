---
layout: page
title: Achieving Stable Flight in GPS-Denied Environments
description: a quadcopter that holds its position indoors and moves small objects
img: assets/img/uav_images/PXL_20250402_002400514.PORTRAIT.jpg
importance: 70
category:
related_publications: false
---

In high school, I started a drone team for my school's [Technology Student Association](https://tsaweb.org/) chapter and was its captain for three years. We built a quadcopter that could hover in place indoors without GPS and pick up and move objects. In 2024, we got third at the Washington TSA State Conference and competed at Nationals.

I designed the UAV, did the wiring and software setup, and flew it. My teammates helped with design ideas, drafted engineering drawings, and built obstacles to practice with.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        <video controls muted playsinline preload="none" class="img-fluid rounded z-depth-1" aria-label="Quadcopter hovering beside a white PVC hurdle inside a netted arena" poster="{{ '/assets/img/uav_images/story/hover-poster.jpg' | relative_url }}">
            <source src="{{ '/assets/img/uav_images/story/hover.mp4' | relative_url }}" type="video/mp4">
            Your browser does not support the video tag.
        </video>
    </div>
</div>
<div class="caption">
    Position holding performance
</div>

## The Competition

Competitors had to fly a quadcopter past obstacles inside a small netted area and move small objects. COTS drones were not allowed, and building our own was necessary anyway. This project proved to be quite the challenge. Consumer drones (think DJI) achieve such stable performance because of a complex suite of sensors. Most hobby drones don't have that.

A teacher gave me a partially working FPV quadcopter, which I rebuilt to get practice flying, and I eventually scavenged it for parts.

<div class="row justify-content-sm-center">
    <div class="col-sm-8 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/other_images/PXL_20230119_003632201.PORTRAIT.jpg" alt="Small black quadcopter with blue propellers on a table" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    The quadcopter I rebuilt
</div>

## The First Drone

Our first drone had a 3D printed frame, partially designed by a teammate, with a claw underneath. This was my first time making a DIY quadcopter (or any complicated electronics project), and the learning curve with drone software and hardware felt very steep. Our first drone ran iNav and then ArduPilot, but the ArduPilot configuration was not ideal.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/story/first-frame.jpg" alt="White 3D printed quadcopter with blue propellers on a wooden table" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/story/claw.jpg" alt="Black 3D printed quadcopter lying upside down with a three-fingered claw on its underside" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    Two early frame designs
</div>

It flew eventually, but the frame wasn't nearly stiff enough, and it oscillated horribly.

<div class="row justify-content-sm-center">
    <div class="col-sm-8 mt-3 mt-md-0">
        <video controls muted playsinline preload="none" class="img-fluid rounded z-depth-1" aria-label="Shaky onboard camera view over a lawn with flight data overlaid" poster="{{ '/assets/img/uav_images/story/pilot-view-poster.jpg' | relative_url }}">
            <source src="{{ '/assets/img/uav_images/story/pilot-view.mp4' | relative_url }}" type="video/mp4">
            Your browser does not support the video tag.
        </video>
    </div>
</div>
<div class="caption">
    The view from the drone's camera
</div>

That video does not show the full extent of the vibrations--it seemed like it was going to tear itself apart. Against my better judgement, I hot-glued wooden dowels to turn its X shape into a square, reinforcing the arms. This approach helped, but frankly, the design was just not up to the task. With our limited time, we pushed ahead and kept preparing for the competition.

Then, just days before the 2023 state conference, it seemed to fall out of the air.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/story/crash.jpg" alt="Broken quadcopter on a workbench with its arms snapped off and one motor hanging by its wires" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    I honestly almost cried :(
</div>


It was not repairable in the time we had left. We had to withdraw from the competition. I'm still not sure exactly what caused the crash. The vibrations likely played a role, and my best guess is that they caused a control wire (RX SBUS, maybe?) to come loose.

In a way, the cause didn't matter. Our drone had fundamental problems that made it unsuitable to compete with, and I didn't have enough practice flying it.

## Starting Over

We didn't reuse any of that first design. I taught myself CAD and designed new frame plates based on the open-source Source One V5, making them longer and adding mounting points for all of our sensors. The plates are 3D printed, so they were easy to customize. The arms and center brace are carbon fiber, though. This hybrid approach worked shockingly well.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/story/carbon-frame.jpg" alt="Bare quadcopter frame with four carbon fiber arms and a long black 3D printed plate" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    Carbon fiber arms with a 3D printed plate
</div>

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        <video controls muted playsinline preload="none" class="img-fluid rounded z-depth-1" aria-label="Quadcopter taking off from a wooden step and blowing leaves away" poster="{{ '/assets/img/uav_images/story/takeoff-poster.jpg' | relative_url }}">
            <source src="{{ '/assets/img/uav_images/story/takeoff.mp4' | relative_url }}" type="video/mp4">
            Your browser does not support the video tag.
        </video>
    </div>
</div>
<div class="caption">
    The first flight of the year on the frame I designed
</div>

The landing gear kept breaking, so I redesigned it with metal inserts and screws that go all the way through. The extra weight was not significant compared to the rest of the drone.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image7.jpg" alt="Four carbon fiber arms with thin 3D printed landing legs" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image25.jpg" alt="Thicker black landing leg with metal screw inserts" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    The original landing gear and the stronger version
</div>

## Building It

Much of the process is not dissimilar from a normal drone build. I started by making the frame. M3 inserts are set into the 3D printed plates so the screws can't strip the PLA. The motors, battery connector, and capacitor are all soldered to the ESC. The capacitor smooths out voltage spikes, preventing brownouts.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image11.jpg" alt="Black 3D printed plate with metal inserts" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image18.jpg" alt="ESC board with four motors and wires" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image5.jpg" alt="ESC mounted on the frame with motors and wiring" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    Assembling the frame
</div>

We switched from a SpeedyBee flight controller to a Pixhawk. The SpeedyBee FC supposedly supported ArduPilot, but I found it to be lacking. The Pixhawk is above the ESC on a custom 3D printed mount. I used velcro so it's easy to remove, and there's a layer of cardboard in between to dampen vibrations. It gets power from a separate power module. The external compass, telemetry radio, video transmitter, camera, and servo all needed custom-soldered wiring.

The compass and barometer are on the top plate to keep them away from large metallic objects and the battery and motor cables, since those cause electrical interference.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image33.jpg" alt="Taped telemetry radio with a custom wiring harness and antenna" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image40.jpg" alt="Pixhawk flight controller on its mount with a cardboard pad underneath" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image38.jpg" alt="Small compass board with red LEDs on a black printed plate" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    The telemetry radio and its harness, the Pixhawk, and the compass
</div>

My favorite detail on the drone is one of the weirdest. Before the 2024 state competition, I realized I didn't have a good power supply for the servo motor. I noticed the video transmitter had a 5V battery eliminator circuit built in, so I wired the servo to it. Even when the servo stalled, the VTX could deliver enough power. This bodge ended up becoming a permanent choice because it worked perfectly fine.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/wiring_diagram.jpg" alt="Wiring diagram of the drone electronics" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    Wiring diagram
</div>

## Holding Position Without GPS

Our goal was position holding, i.e. the ability to let go of the controls and have the quadcopter hover without moving. You'd usually use GPS for this, but that doesn't work indoors. Instead, the Pixhawk uses ArduPilot to combine measurements from several sensors:

- Accelerometers, gyroscopes, and compasses in the Pixhawk measure acceleration, rotation, and heading. Accelerometers cannot hold position on their own because they tend to drift.
- LiDAR measures altitude by using time-of-flight.
- The barometer uses air pressure to find altitude, as a backup to the LiDAR. It's less accurate, and it especially struggles inside because of wind caused by the propellers. If the LiDAR and barometer get different readings, ArduPilot uses other sensors to determine which is more accurate.
- Optical flow measures movement over the ground. It's essentially a camera pointed down, like the sensor in a computer mouse, and it's what makes position holding possible without GPS.

The optical flow board actually has its own LiDAR built in, but its range was too short. We added a separate, more powerful one.

<div class="row justify-content-sm-center">
    <div class="col-sm-8 mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/story/sensors.jpg" alt="Blue optical flow board next to a black LiDAR sensor on the underside of the quadcopter" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    The optical flow sensor (blue) and LiDAR (black)
</div>

With all of these sensors and lots of time digging through ArduPilot parameters, we really did achieve position holding. I could let go of the sticks and leave the drone hovering in place. This control meant I could fly it with a much finer degree of precision in the competition. Without it, I don't know that we could have succeeded at all.

### Choosing the Software

There were two popular alternatives to ArduPilot that we considered: Betaflight and iNav. Betaflight is intended for racing drones, and it's not designed for holding position with optical flow and LiDAR.

iNav seemed very promising. It was easy to configure, and the quadcopter flew well without any tuning. The big issue was that the drone couldn't take off in position hold mode. I had to take off in altitude hold mode and switch in the air, which meant a few hazardous seconds where I wasn't fully in control. It also supported less hardware. ArduPilot was harder to set up, but it was more configurable and could take off in position hold mode.

### Tuning

ArduPilot is configured using hundreds of parameters. They are edited in Mission Planner, which runs on a laptop. With a telemetry radio, we could change settings wirelessly and see altitude, battery voltage, and sensor readings in real time. After a flight, we could also go through the logs to see how the drone had behaved.

We ran into two main challenges: 
- The drone shook in flight until I turned down the PID gains. It was much less significant than our first drone but was still an issue. This tuning made it feel "floaty," but I could actually control it.
- ArduPilot typically requires GPS, battery sensors, and more before it lets you arm the motors. Since we were flying in an enclosed space, we disabled checks that were not applicable.

## Picking Things Up

After the first claw that was bulky and weak, we went with something simpler: a 3D printed tray that gets tilted by a servo. It worked pretty well! At the 2024 state conference, we were able to drop off objects with it.

For Nationals, I designed a gripper with two jaws that slide on a rack and pinion. I eventually extended its length so landing didn't have to be as precise.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/story/tray.jpg" alt="Square black 3D printed tray attached to a servo" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/story/gripper.jpg" alt="Underside of the quadcopter with an orange two-jaw gripper and blue servo" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    The tray and gripper
</div>

The gripper needed a continuous-rotation servo. Most servos rotate just 180 degrees, and the continuous ones I found were too weak, so I modified one. I opened up a strong servo, used a Dremel to grind down the pin that limits it, and glued its position sensor in place so it would spin freely. The plastic parts of the gripper are lubricated with candle wax to keep everything sliding smoothly.

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image6.jpg" alt="Blue servo with its gears exposed" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/image30.jpg" alt="Metal servo gear held in tweezers, with its limiting pin ground down" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    Modifying the servo
</div>


<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/cad/cad1.jpg" alt="CAD model of the quadcopter frame with gripper rack" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/cad/cad2.jpg" alt="CAD model of the gripper rack and rail assembly" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    The drone CAD
</div>

<div class="row">
    <div class="col-sm mt-3 mt-md-0">
        {% include figure.liquid loading="lazy" path="assets/img/uav_images/story/gripper-drawing.png" alt="Engineering drawing of the gripper parts with dimensions" class="img-fluid rounded z-depth-1" %}
    </div>
</div>
<div class="caption">
    A teammate's engineering drawing of the gripper
</div>

## Reflection

Air from the propellers could blow away the objects we were trying to pick up, which is a bit of a problem for a drone that picks up objects. I'd try slightly smaller propellers with more spacing between them. I'd also spend a lot more time flying. We put most of our time into designing and building the drone and not nearly enough into practicing with it.

Even with those caveats, I'm tremendously proud of what I accomplished with this project. I went into it with limited electronics and hardware experience and managed to make a custom drone with capabilities uncommon in the hobby space. It taught me so much about every aspect of the engineering process, and the knowledge I gained paid off well into college.