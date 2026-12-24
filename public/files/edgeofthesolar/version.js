// The version number is the first thing the player sees (studio rule). Major update +0.1, minor +0.01. Change it on EVERY update and add a section to CHANGELOG.md.
window.VERSION = '0.41';
(function () { var n = document.querySelectorAll('.verline'); for (var i = 0; i < n.length; i++) n[i].textContent = 'v' + window.VERSION; })();
