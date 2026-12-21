// The version number is the first thing the player sees (studio rule). Rule: a major update raises it by 0.1 (0.9 -> 1.0), a minor one by 0.01 (0.9 -> 0.91). Change it on every update, and add a line to CHANGELOG.md.
window.VERSION = '1.04';
(function () { var n = document.querySelectorAll('.verline'); for (var i = 0; i < n.length; i++) n[i].textContent = 'v' + window.VERSION; })();
