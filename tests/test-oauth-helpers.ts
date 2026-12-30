import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  createOAuthState,
  deleteGitHubSession,
  getGitHubSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  parseCookieHeader,
  renderOAuthCallbackHtml,
  saveGitHubSession
} from '../server/oauthHelpers.js';

test('parseCookieHeader parses standard and URL-encoded cookies safely', () => {
  const cookies = parseCookieHeader('oauth_state_nonce=abc123; theme=dark%20mode; bad=%E0%A4%A');
  assert.equal(cookies.oauth_state_nonce, 'abc123');
  assert.equal(cookies.theme, 'dark mode');
  assert.equal(cookies.bad, '%E0%A4%A');
});

test('createOAuthState and consumeOAuthState enforce browser-bound single-use CSRF state', () => {
  const { state, nonce } = createOAuthState();
  assert.equal(consumeOAuthState(state, 'wrong-nonce'), false);
  // State must already be consumed after first check (single-use)
  assert.equal(consumeOAuthState(state, nonce), false);

  const pair2 = createOAuthState();
  assert.equal(consumeOAuthState(pair2.state, pair2.nonce), true);
  assert.equal(consumeOAuthState(pair2.state, pair2.nonce), false);
});

test('session store saves, retrieves, and deletes GitHub sessions', () => {
  saveGitHubSession('sid-test-1', { accessToken: 'tok-secret', login: 'octocat', scope: 'repo workflow' });
  const loaded = getGitHubSession('sid-test-1');
  assert.ok(loaded);
  assert.equal(loaded.login, 'octocat');
  deleteGitHubSession('sid-test-1');
  assert.equal(getGitHubSession('sid-test-1'), null);
});

test('isAllowedRequestOrigin enforces exact APP_URL origin match', () => {
  const prev = process.env.APP_URL;
  try {
    process.env.APP_URL = 'https://ais-dev-example.run.app/';
    assert.equal(getRedirectUri('/auth/callback'), 'https://ais-dev-example.run.app/auth/callback');
    assert.equal(isAllowedRequestOrigin('https://ais-dev-example.run.app'), true);
    assert.equal(isAllowedRequestOrigin('https://evil.run.app'), false);
    assert.equal(isAllowedRequestOrigin(undefined), false);
  } finally {
    process.env.APP_URL = prev;
  }
});

test('renderOAuthCallbackHtml safely escapes error messages against script breakout', () => {
  const html = renderOAuthCallbackHtml(false, '</script><script>alert(1)</script>');
  assert.ok(!html.includes('</script><script>'));
  assert.ok(html.includes('\\u003c/script>'));
  assert.ok(html.includes('window.opener.postMessage'));
});
