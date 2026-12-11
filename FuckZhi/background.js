const attachDebugger = (target) =>
  new Promise((resolve, reject) => {
    chrome.debugger.attach(target, '1.3', () => {
      if (chrome.runtime.lastError) {
        const msg = chrome.runtime.lastError.message || '';
        if (msg.includes('Already attached') || msg.includes('Another debugger')) {
          resolve();
        } else {
          reject(new Error(msg));
        }
      } else {
        resolve();
      }
    });
  });

const sendCommand = (target, method, params = {}) =>
  new Promise((resolve, reject) => {
    chrome.debugger.sendCommand(target, method, params, (res) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(res);
      }
    });
  });

const detachDebugger = (target) =>
  new Promise((resolve) => {
    chrome.debugger.detach(target, () => {
      void chrome.runtime.lastError;
      resolve();
    });
  });

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender.tab && sender.tab.id;
  if (!tabId) {
    sendResponse({ ok: false, error: '无法获取标签页 ID' });
    return false;
  }

  const target = { tabId };

  if (msg.type === 'REAL_CLICK') {
    (async () => {
      try {
        await attachDebugger(target);
        const { x, y } = msg;
        await sendCommand(target, 'Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x,
          y
        });
        await sendCommand(target, 'Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x,
          y,
          button: 'left',
          clickCount: 1
        });
        await sendCommand(target, 'Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x,
          y,
          button: 'left',
          clickCount: 1
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (msg.type === 'DETACH_DEBUGGER') {
    detachDebugger(target).then(() => sendResponse({ ok: true }));
    return true;
  }

  return false;
});