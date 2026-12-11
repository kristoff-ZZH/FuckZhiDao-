(() => {
  if (window !== window.top || window.__zhsHelperV2) return;
  window.__zhsHelperV2 = true;

  let handledPopups = 0;
  let isHandling = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const isVisible = (el) => {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      parseFloat(style.opacity) > 0 &&
      rect.width > 0 &&
      rect.height > 0
    );
  };

  // 顶部状态条
  const statusEl = document.createElement('div');
  statusEl.style.cssText =
    'position:fixed;top:12px;right:12px;z-index:999999;background:rgba(0,0,0,0.82);color:#fff;padding:6px 12px;border-radius:6px;font-size:12px;pointer-events:none;font-family:sans-serif;';
  statusEl.textContent = 'V2真实点击运行中 | 已处理: 0';
  document.body.appendChild(statusEl);

  const setStatus = (msg) => {
    statusEl.textContent = `V2真实点击运行中 | 已处理: ${handledPopups}${msg ? ' | ' + msg : ''}`;
  };

  // 计算目标元素中心坐标，交由 background.js 发起浏览器底层真实点击
  const realHardwareClick = async (el) => {
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    await sleep(150);
    const rect = el.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2);
    const y = Math.round(rect.top + rect.height / 2);

    if (x <= 0 || y <= 0) {
      el.click();
      return false;
    }

    const res = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'REAL_CLICK', x, y }, (r) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
        } else {
          resolve(r || { ok: false, error: '后台无响应' });
        }
      });
    });

    if (!res.ok) {
      setStatus(`点击失败: ${res.error}`);
      el.click();
      return false;
    }
    return true;
  };

  const detach = () => {
    chrome.runtime.sendMessage({ type: 'DETACH_DEBUGGER' }, () => {
      void chrome.runtime.lastError;
    });
  };

  setInterval(async () => {
    if (isHandling) return;

    // 0. 若存在“未作答不能关闭”提示框，先用真实点击关掉
    const alertBox = Array.from(
      document.querySelectorAll('.el-dialog__wrapper, .el-dialog, .el-message-box__wrapper')
    ).find((el) => isVisible(el) && /未作答|不能关闭/.test(el.textContent));

    if (alertBox) {
      const dismissBtn =
        alertBox.querySelector('.el-dialog__headerbtn, .el-message-box__headerbtn, .el-dialog__close, button') ||
        Array.from(alertBox.querySelectorAll('button, span, i')).find(
          (el) => isVisible(el) && /^(确定|知道了|关闭|×)$/.test(el.textContent.trim())
        );
      if (dismissBtn) {
        isHandling = true;
        try {
          setStatus('关闭提示框');
          await realHardwareClick(dismissBtn);
          await sleep(500);
        } finally {
          detach();
          isHandling = false;
        }
      }
      return;
    }

    // 1. 精准定位智慧树弹题弹窗 #playTopic-dialog
    const directDialog = document.querySelector('#playTopic-dialog');
    const quizDialog = isVisible(directDialog) ? directDialog : null;

    if (quizDialog) {
      isHandling = true;
      try {
        const pages = Array.from(
          quizDialog.querySelectorAll('.el-pagination .el-pager li.number')
        ).filter(isVisible);
        const totalPages = Math.max(pages.length, 1);

        for (let i = 0; i < totalPages; i++) {
          if (pages.length > 1) {
            setStatus(`切到第 ${i + 1} 题`);
            await realHardwareClick(pages[i]);
            await sleep(400);
          }

          const firstOption = Array.from(
            quizDialog.querySelectorAll('ul.topic-list > li.topic-item')
          ).find(isVisible);

          if (firstOption) {
            const clickTarget =
              firstOption.querySelector('.item-topic, .topic-option-item') || firstOption;
            setStatus(`点击选项 (${i + 1}/${totalPages})`);
            await realHardwareClick(clickTarget);
            await sleep(800);
          } else {
            setStatus('未找到选项');
          }
        }

        const closeBtn =
          Array.from(quizDialog.querySelectorAll('button, div, span, a')).find(
            (el) =>
              isVisible(el) &&
              el.children.length <= 1 &&
              /^(关闭|确定|提交|完成)$/.test(el.textContent.trim())
          ) || quizDialog.querySelector('.btn, .el-dialog__headerbtn');

        if (closeBtn) {
          setStatus('点击关闭');
          await realHardwareClick(closeBtn);
          await sleep(800);
        }

        if (!isVisible(quizDialog)) {
          handledPopups += 1;
          setStatus('');
        } else {
          setStatus('弹窗未关闭，将重试');
        }
      } finally {
        detach();
        await sleep(800);
        isHandling = false;
      }
      return;
    }

    // 2. 视频静音、自动续播、完播切下一节
    const video = document.querySelector('video');
    if (video) {
      if (!video.muted) video.muted = true;
      if (video.ended) {
        const nextBtn =
          Array.from(document.querySelectorAll('#nextBtn, .nextButton, .next_lesson_bg')).find(isVisible) ||
          Array.from(document.querySelectorAll('button, a, div, span')).find(
            (el) => isVisible(el) && el.children.length === 0 && /下一节|下一课/.test(el.textContent.trim())
          );
        if (nextBtn) {
          isHandling = true;
          try {
            setStatus('切换下一节');
            await realHardwareClick(nextBtn);
            await sleep(1000);
          } finally {
            detach();
            isHandling = false;
          }
        }
      } else if (video.paused) {
        video.play().catch(async () => {
          const playBtn = Array.from(document.querySelectorAll('#playButton, .playButton')).find(isVisible);
          if (playBtn) {
            isHandling = true;
            try {
              await realHardwareClick(playBtn);
            } finally {
              detach();
              isHandling = false;
            }
          }
        });
      }
    }
  }, 3000);
})();