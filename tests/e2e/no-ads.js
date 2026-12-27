'use strict';
// Tests must never load real Google ads: that would send fake traffic to the site's AdSense account.
// Chrome is started so that it cannot find the ad servers at all.
const HOSTS = ['*.googlesyndication.com', '*.doubleclick.net', '*.adtrafficquality.google', '*.googleadservices.com', '*.fundingchoicesmessages.google.com', 'fundingchoicesmessages.google.com'];
exports.ARGS = ['--host-resolver-rules=' + HOSTS.map(h => 'MAP ' + h + ' ~NOTFOUND').join(', ')];
/** True for the "could not load" message Chrome prints about a blocked ad server. */
exports.isAd = url => /^https:\/\/([a-z0-9-]+\.)*(googlesyndication|doubleclick|adtrafficquality|googleadservices|fundingchoicesmessages\.google)\./.test(url || '');
/** Closes Chrome, but never waits for ever: on Windows its shutdown sometimes hangs after all tests are done. */
exports.close = b => b && Promise.race([b.close().catch(() => {}), new Promise(r => setTimeout(r, 8000))]);
