// The version number is the first thing the player sees (studio rule). Rule: a major update raises it by 0.1 (0.8 -> 0.9), a minor one by 0.01 (0.8 -> 0.81). Change it on every update, and add a line to CHANGELOG.md.
window.VERSION = '0.8';
(function () { var n = document.querySelectorAll('.verline'); for (var i = 0; i < n.length; i++) n[i].textContent = 'v' + window.VERSION; })();
