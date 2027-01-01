"use strict";
// Stare Down — core
// Server settings, screen canvas and small helpers shared by every other file.

// Inside the phone app, Duel + leaderboard talk to the online server (set in config.js).
// On the website they use the same server that served the page.
const NATIVE = !!window.Capacitor?.isNativePlatform?.();
const SERVER = NATIVE ? (window.STARE_SERVER || '').replace(/\/$/, '') : '';
const API = path => (SERVER || '') + '/api/' + path;
const WEB_URL = SERVER || (location.origin + location.pathname.replace(/[^/]*$/, ''));
const HDRS = { 'ngrok-skip-browser-warning': '1' };

const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
const video = $('cam');
let W, H;
function resize(){ const d = Math.min(devicePixelRatio||1, 2); W = innerWidth; H = innerHeight; cv.width = W*d; cv.height = H*d; ctx.setTransform(d,0,0,d,0,0); }
addEventListener('resize', resize); resize();
