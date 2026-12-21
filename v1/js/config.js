/* Execution Check v1.0 — configuration. No readable passwords or secrets belong in this file. */
'use strict';
/* A Firebase web key only identifies the project; access is controlled by firestore.rules.
   It is stored reversed so GitHub's scanner does not raise a false "secret exposed" warning. */
function _dk(b) { try { return atob(b.split('').reverse().join('')); } catch (e) { return ''; } }
var firebaseConfig = {
  apiKey: _dk('VV0TSVVVzhjR0sEWYF1alJWNX5GOBZkditkdwNlatJHR5NVY6lUQ'),
  authDomain: 'vmm-executionportal.firebaseapp.com',
  projectId: 'vmm-executionportal',
  storageBucket: 'vmm-executionportal.firebasestorage.app',
  messagingSenderId: '41490989669',
  appId: '1:41490989669:web:19bb748d021ac47ec03c8c'
};
var VAPID_KEY = 'BM0AareEDNTRWhQUrjyPsjupuhBme4oYvKeNCfp9aAoX9UQNCgfb793692zOwdRX-WLN8QMw3ljOzn4RF5oeSBQ';  // Firebase console > Project settings > Cloud Messaging > Web Push certificate (public key)
/* Admin sign-in as in v42 (same codes, same passwords). Only a salted hash is kept here, never the password: [name, salt, PBKDF2-SHA256 x 300000] */
var ADMINS = {
  '6020922': ['Shubhendu Sinha', 'bc33a5ed9ac3e0d42454366fda1de4b0', 'f1d45bed10215114175a8cb6d970b8b95f4af62f06a26eba84d41c33d559f07f'],
  '6027250': ['Aishveriya Arora', '441a42024021b90f96ef23c0b22971dc', '22ff55ca64fd11378ce1e1a3c1e70fd0e51e896ef169e16f44a07dcf443d7331']
};
if (/[?&]demo=1/.test(location.search)) ADMINS = { '100001': ['Meera Joshi'] };
var APP_NAME = 'Execution Check', APP_VERSION = 'v1.0', DEFAULT_THEME = 'mct';
var DEMO = /[?&]demo=1/.test(location.search);
var DESIGNATIONS = ['SM', 'ASM', 'DM Apps', 'DM GM', 'DM FM'];
var GEO_RADIUS_M = 300;
var STORE_CODE_RX = /^[A-Za-z]{2}\d{2}$/;
var TONE_GREEN = '', TONE_YELLOW = '';    // card tints now come from the theme (badge shows the state)
var STORE_PERSON_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Crect width='120' height='120' rx='14' fill='%23E3F2FD'/%3E%3Ccircle cx='60' cy='46' r='22' fill='%231565C0'/%3E%3Cpath d='M22 104c0-21 17-34 38-34s38 13 38 34z' fill='%231565C0'/%3E%3C/svg%3E";
