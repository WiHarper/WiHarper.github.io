// get the ninja-keys element
const ninja = document.querySelector('ninja-keys');

// add the home and posts menu items
ninja.data = [{
    id: "nav-about",
    title: "About",
    section: "Navigation",
    handler: () => {
      window.location.href = "/";
    },
  },{id: "nav-resume",
          title: "Resume",
          description: "",
          section: "Navigation",
          handler: () => {
            window.location.href = "/resume/";
          },
        },{id: "nav-projects",
          title: "Projects",
          description: "",
          section: "Navigation",
          handler: () => {
            window.location.href = "/projects/";
          },
        },{id: "projects-tracking-planes-150-miles-away-on-strict-dorm-wifi",
          title: 'Tracking Planes 150 Miles Away on Strict Dorm WiFi',
          description: "overcoming humidity and client isolation with a Pi Zero 2 W and custom antenna",
          section: "Projects",handler: () => {
              window.location.href = "/projects/adsb/";
            },},{id: "projects-live-rocket-telemetry-and-logging-in-two-weeks",
          title: 'Live Rocket Telemetry and Logging in Two Weeks',
          description: "creating a custom logging and telemetry system for my L1 certification rocket",
          section: "Projects",handler: () => {
              window.location.href = "/projects/avio/";
            },},{id: "projects-nfc-energy-harvesting-pcb-business-card-with-an-mcu",
          title: 'NFC Energy-Harvesting PCB Business Card with an MCU',
          description: "using RF to power an MCU and 21 animated LEDs from a smartphone",
          section: "Projects",handler: () => {
              window.location.href = "/projects/businesscard/";
            },},{id: "projects-a-diy-integrated-circuit-clock-and-case",
          title: 'A DIY Integrated Circuit Clock and Case',
          description: "making a case (literal and figurative) for an AliExpress project, breaking it, and fixing it",
          section: "Projects",handler: () => {
              window.location.href = "/projects/clock/";
            },},{id: "projects-hardware-audio-control-for-windows-apps",
          title: 'Hardware Audio Control for Windows Apps',
          description: "a six-slider volume mixer I&#39;ve used daily since high school",
          section: "Projects",handler: () => {
              window.location.href = "/projects/deej/";
            },},{id: "projects-smart-nfc-holiday-cards-and-greeting-system",
          title: 'Smart NFC Holiday Cards and Greeting System',
          description: "adapting my light-up business card for the holidays and making a custom greeting page",
          section: "Projects",handler: () => {
              window.location.href = "/projects/holidaycard/";
            },},{id: "projects-experimenting-with-synthetic-aperture-radar",
          title: 'Experimenting with Synthetic Aperture Radar',
          description: "building and testing a handheld radar at MIT Lincoln Laboratory&#39;s LLRISE program",
          section: "Projects",handler: () => {
              window.location.href = "/projects/radar/";
            },},{id: "projects-simple-amp-cheap-digital-signage-from-a-pi-400",
          title: 'Simple &amp;amp; Cheap Digital Signage from a Pi 400',
          description: "putting together an &quot;it just works&quot; display system for my college commons",
          section: "Projects",handler: () => {
              window.location.href = "/projects/signage/";
            },},{id: "projects-achieving-stable-flight-in-gps-denied-environments",
          title: 'Achieving Stable Flight in GPS-Denied Environments',
          description: "featuring position-holding, a gripper, and sensor fusion with optical flow and LiDAR",
          section: "Projects",handler: () => {
              window.location.href = "/projects/uav/";
            },},{
        id: 'social-email',
        title: 'email',
        section: 'Socials',
        handler: () => {
          window.open("mailto:%68%65%6C%6C%6F@%77%69%6C%73%6F%6E%68%61%72%70%65%72.%6E%65%74", "_blank");
        },
      },{
        id: 'social-github',
        title: 'GitHub',
        section: 'Socials',
        handler: () => {
          window.open("https://github.com/WiHarper", "_blank");
        },
      },{
        id: 'social-instagram',
        title: 'Instagram',
        section: 'Socials',
        handler: () => {
          window.open("https://instagram.com/wils.harp", "_blank");
        },
      },{
        id: 'social-linkedin',
        title: 'LinkedIn',
        section: 'Socials',
        handler: () => {
          window.open("https://www.linkedin.com/in/wilson-harper", "_blank");
        },
      },{
      id: 'light-theme',
      title: 'Change theme to light',
      description: 'Change the theme of the site to Light',
      section: 'Theme',
      handler: () => {
        setThemeSetting("light");
      },
    },
    {
      id: 'dark-theme',
      title: 'Change theme to dark',
      description: 'Change the theme of the site to Dark',
      section: 'Theme',
      handler: () => {
        setThemeSetting("dark");
      },
    },
    {
      id: 'system-theme',
      title: 'Use system default theme',
      description: 'Change the theme of the site to System Default',
      section: 'Theme',
      handler: () => {
        setThemeSetting("system");
      },
    },];
