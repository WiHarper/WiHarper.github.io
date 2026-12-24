// before the page draws: the saved light/dark choice (dark by default, like Burnout)
document.documentElement.dataset.theme = localStorage.getItem("tinyfc-theme") || "dark";
