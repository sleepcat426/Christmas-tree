// --- 1. 驚喜禮物資料庫 ---
const giftsData = [
  { 
    icon: '🐧', 
    title: '可愛企鵝兌換券', 
    desc: '憑此券獲得一隻超可愛的企鵝 Pingu！願它陪你度過每一個溫暖的冬夜。' 
  },
  { 
    icon: '🧩', 
    title: '客製企鵝積木兌換券', 
    desc: '憑此券可獲得一組精緻的客製企鵝積木，打造屬於你的獨特聖誕驚喜！' 
  },
  { 
    icon: '🍫', 
    title: '雪吻巧克力兌換券', 
    desc: '憑此券可獲得一份任何口味雪吻巧克力，甜蜜你的冬天！' 
  }
];

// --- 1.5 雙音樂切換、互動小指引與信件彈窗控制 ---
const bgMusic = new Audio('christmas-music.mp3');
bgMusic.loop = true;

// 第二首歌：點開信件時播放的專屬音樂
const letterMusic = new Audio('letter-music.mp3');
letterMusic.loop = true;

let isPlayingMusic = false;
let wasBgMusicPlayingBeforeLetter = false;

function switchToLetterMusic() {
  wasBgMusicPlayingBeforeLetter = !bgMusic.paused;
  bgMusic.pause();
  letterMusic.volume = 1;
  letterMusic.currentTime = 0;
  letterMusic.play().then(() => {
    isPlayingMusic = true;
    const btn = document.getElementById('music-btn');
    if (btn) btn.textContent = '⏸️ 暫停背景音樂';
  }).catch(err => console.log("Letter music play blocked:", err));
}

function restoreBgMusic() {
  letterMusic.pause();
  const btn = document.getElementById('music-btn');
  if (wasBgMusicPlayingBeforeLetter) {
    bgMusic.play().then(() => {
      isPlayingMusic = true;
      if (btn) btn.textContent = '⏸️ 暫停背景音樂';
    }).catch(err => console.log("Bg music resume blocked:", err));
  } else {
    isPlayingMusic = false;
    if (btn) btn.textContent = '🎵 播放背景音樂';
  }
}

const guidePill = document.getElementById('guide-pill');
const guideText = document.getElementById('guide-text');
const letterModal = document.getElementById('letter-modal');
const closeLetterBtn = document.getElementById('close-letter-btn');
const starHotspot = document.getElementById('star-hotspot');

// 共用進度與狀態變數
let currentStep = 0; // 0:等企鵝, 1:點禮物, 2:看照片, 3:點星星(解鎖), 4:完成
let starScreenPos = { x: 0, y: 0, radius: 85 };
const loadedPhotos = [];
const viewedPhotos = new Set();
const openedGifts = new Set();

function updateGuide(step, text) {
  if (step <= currentStep && step !== 0) return;
  currentStep = step;
  if (guidePill && guideText) {
    guideText.textContent = text;
    guidePill.classList.remove('hidden');
  }
}

function openLetterModal() {
  playBellSound();
  if (letterModal) letterModal.classList.remove('hidden');
  updateGuide(4, '🎄 願妳擁有最幸福美好的聖誕節 ❤️');
  switchToLetterMusic();
}

function closeLetterModal() {
  if (letterModal) letterModal.classList.add('hidden');
  restoreBgMusic();
}

// 統一檢查是否已解鎖星星信件（必須先拆完 3 個禮物 + 看完所有照片）
function handleStarClick() {
  if (openedGifts.size < giftsData.length) {
    playBellSound();
    if (guideText) {
      guideText.textContent = `🎁 還有 ${giftsData.length - openedGifts.size} 個禮物盒沒拆開喔，先拆完禮物再來點星星吧！`;
    }
    return;
  }

  if (currentStep < 3) {
    playBellSound();
    const remainingPhotos = Math.max(1, loadedPhotos.length - viewedPhotos.size);
    if (guideText) {
      guideText.textContent = `📸 還差 ${remainingPhotos} 張回憶照片沒看完喔！點擊樹身展開星海，看完就解鎖星星的秘密 ✨`;
    }
    return;
  }

  // 全部解鎖（currentStep >= 3），正式開啟信件並播放第二首歌！
  openLetterModal();
}

// 綁定樹頂星星實體觸控按鈕
if (starHotspot) {
  starHotspot.addEventListener('click', (e) => {
    e.stopPropagation();
    handleStarClick();
  });
}

if (closeLetterBtn) {
  closeLetterBtn.addEventListener('click', closeLetterModal);
}
if (letterModal) {
  letterModal.addEventListener('click', (e) => {
    if (e.target === letterModal) closeLetterModal();
  });
}

// --- 2. 互動 3D 星塵與照片聖誕樹引擎（平板/電腦雙端高效能滿幀版） ---
const maxFolderPhotos = 20;
const treeCanvas = document.getElementById('tree-canvas');

if (treeCanvas) {
  const ctx = treeCanvas.getContext('2d');

  let treeAngle = 0;
  let targetSpread = 0;
  let currentSpread = 0;
  let isDragging = false;
  let dragMoved = false;
  let isTouching = false;
  let lastX = 0;
  let velocityX = 0.012;
  let initialPinchDist = null;
  let hoverPhotoIndex = -1;

  let carouselScroll = 0;
  let targetCarouselIdx = 0;
  let lastAutoSlideTime = 0;
  const autoSlideDelay = 2000;

  let hasRealPhotos = false;

  function checkAllPhotosViewed(index) {
    if (loadedPhotos.length === 0) return;
    viewedPhotos.add(index);

    if (currentStep === 2) {
      const total = loadedPhotos.length;
      if (viewedPhotos.size < total) {
        if (guideText) {
          guideText.textContent = `📸 已瀏覽 ${viewedPhotos.size} / ${total} 張回憶（點擊樹身展開自動播放，看完解鎖最後驚喜 ✨）`;
        }
      } else {
        updateGuide(3, '🌟 所有回憶都看完啦！最後點擊樹頂發光的星星，有一封給妳的信 💌');
      }
    }
  }

  function createFallbackCard(emoji, bgColor1, bgColor2) {
    const offCanvas = document.createElement('canvas');
    offCanvas.width = 200;
    offCanvas.height = 200;
    const oCtx = offCanvas.getContext('2d');
    const grad = oCtx.createLinearGradient(0, 0, 200, 200);
    grad.addColorStop(0, bgColor1);
    grad.addColorStop(1, bgColor2);
    oCtx.fillStyle = grad;
    oCtx.fillRect(0, 0, 200, 200);
    oCtx.font = '85px sans-serif';
    oCtx.textAlign = 'center';
    oCtx.textBaseline = 'middle';
    oCtx.fillText(emoji, 100, 105);
    const img = new Image();
    img.src = offCanvas.toDataURL();
    return img;
  }

  function recalculatePhotoLayout() {
    const total = loadedPhotos.length;
    if (total === 0) return;

    loadedPhotos.forEach((p, idx) => {
      p.progress = total === 1 ? 0.45 : 0.16 + (idx / (total - 1)) * 0.66;
      p.baseAngle = idx * 2.39996;
    });
  }

  function addPhotoToTree(imgElement, captionText = '', isReal = true) {
    if (isReal && !hasRealPhotos) {
      loadedPhotos.length = 0;
      viewedPhotos.clear();
      hasRealPhotos = true;
      targetCarouselIdx = 0;
      carouselScroll = 0;
    }

    const maxThumb = 360;
    const natW = imgElement.naturalWidth || imgElement.width || 200;
    const natH = imgElement.naturalHeight || imgElement.height || 200;
    const ratio = Math.min(1, maxThumb / Math.max(natW, natH));

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = Math.round(natW * ratio);
    thumbCanvas.height = Math.round(natH * ratio);
    const tCtx = thumbCanvas.getContext('2d');
    tCtx.drawImage(imgElement, 0, 0, thumbCanvas.width, thumbCanvas.height);

    loadedPhotos.push({
      img: thumbCanvas,
      originalSrc: imgElement.src,
      natW: natW,
      natH: natH,
      caption: captionText,
      progress: 0.2,
      baseAngle: 0,
      screenX: 0,
      screenY: 0,
      screenW: 0,
      screenH: 0,
      isVisible: true
    });

    recalculatePhotoLayout();
  }

  const defaultCards = [
    { emoji: '🎄', c1: '#1e3a8a', c2: '#3b82f6' },
    { emoji: '❤️', c1: '#881337', c2: '#f43f5e' },
    { emoji: '⛄', c1: '#0f766e', c2: '#2dd4bf' },
    { emoji: '✨', c1: '#78350f', c2: '#f59e0b' },
    { emoji: '🎁', c1: '#4c1d95', c2: '#8b5cf6' }
  ];
  defaultCards.forEach(item => {
    const fallbackImg = createFallbackCard(item.emoji, item.c1, item.c2);
    fallbackImg.onload = () => {
      if (!hasRealPhotos) addPhotoToTree(fallbackImg, '', false);
    };
  });

  const photoFolder = '她的照片';
  const extensions = ['jpg', 'JPG', 'png', 'PNG', 'jpeg', 'JPEG'];

  for (let i = 1; i <= maxFolderPhotos; i++) {
    let loadedForIndex = false;
    extensions.forEach(ext => {
      const img = new Image();
      img.src = `${photoFolder}/photo${i}.${ext}`;
      img.onload = () => {
        if (loadedForIndex) return;
        loadedForIndex = true;
        addPhotoToTree(img, '', true);
      };
    });
  }

  const addPhotoBtn = document.getElementById('add-photo-btn');
  const photoUploadInput = document.getElementById('photo-upload-input');

  if (addPhotoBtn && photoUploadInput) {
    addPhotoBtn.addEventListener('click', () => {
      photoUploadInput.click();
    });

    photoUploadInput.addEventListener('change', (e) => {
      const files = Array.from(e.target.files);
      if (files.length === 0) return;

      files.forEach((file) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const userImg = new Image();
          userImg.src = event.target.result;
          userImg.onload = () => {
            addPhotoToTree(userImg, '', true);
          };
        };
        reader.readAsDataURL(file);
      });

      playBellSound();
      photoUploadInput.value = '';
    });
  }

  const particles = [];
  const totalParticles = 750;
  for (let i = 0; i < totalParticles; i++) {
    const progress = i / totalParticles;
    particles.push({
      progress,
      baseAngle: progress * Math.PI * 24,
      scatterX: (Math.random() - 0.5) * 460,
      scatterY: (Math.random() - 0.5) * 420 - 200,
      scatterZ: (Math.random() - 0.5) * 260,
      colorType: i % 7 === 0 ? 'white' : (i % 3 === 0 ? 'blue' : 'gold')
    });
  }

  function getCanvasPos(clientX, clientY) {
    const rect = treeCanvas.getBoundingClientRect();
    const scaleX = treeCanvas.width / rect.width;
    const scaleY = treeCanvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  function snapCarousel() {
    if (loadedPhotos.length === 0) return;
    targetCarouselIdx = Math.max(0, Math.min(loadedPhotos.length - 1, Math.round(carouselScroll)));
  }

  function checkPhotoHit(x, y, isClick = false) {
    // 1. 備援檢查是否點到樹頂星星
    const distToStar = Math.hypot(x - starScreenPos.x, y - starScreenPos.y);
    const hitStar = distToStar <= starScreenPos.radius;

    if (hitStar) {
      treeCanvas.style.cursor = 'pointer';
      if (isClick) {
        handleStarClick();
        return;
      }
    }

    // 2. 檢查是否點到照片
    let hitIndex = -1;
    let minDistToCenter = Infinity;

    for (let i = 0; i < loadedPhotos.length; i++) {
      const p = loadedPhotos[i];
      if (!p.isVisible) continue;
      const padMargin = currentSpread > 0.5 ? 8 : 2;
      const halfW = p.screenW / 2 + padMargin;
      const halfH = p.screenH / 2 + padMargin;

      if (Math.abs(x - p.screenX) <= halfW && Math.abs(y - p.screenY) <= halfH) {
        const dist = Math.abs(i - carouselScroll);
        if (dist < minDistToCenter) {
          minDistToCenter = dist;
          hitIndex = i;
        }
      }
    }

    hoverPhotoIndex = hitIndex;
    if (!hitStar) {
      treeCanvas.style.cursor = 'pointer';
    }

    if (isClick) {
      if (hitIndex !== -1) {
        if (currentSpread > 0.6 && Math.abs(hitIndex - targetCarouselIdx) > 0.25) {
          targetCarouselIdx = hitIndex;
          playBellSound();
        } else {
          openPhotoModal(loadedPhotos[hitIndex]);
          checkAllPhotosViewed(hitIndex);
        }
      } else {
        // 3. 點擊聖誕樹星塵或空白處：切換「展開走廊 / 收合聖誕樹」
        const cx = treeCanvas.width / 2;
        const distFromCenter = Math.abs(x - cx);
        if (distFromCenter <= 240) {
          targetSpread = targetSpread > 0.5 ? 0 : 1;
          playBellSound();
        }
      }
    }
  }

  treeCanvas.addEventListener('mousedown', (e) => {
    if (isTouching || e.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    lastX = e.clientX;
  });

  window.addEventListener('mousemove', (e) => {
    if (isTouching) return;

    if (e.buttons === 0 && isDragging) {
      isDragging = false;
      if (targetSpread > 0.5) snapCarousel();
    }

    const pos = getCanvasPos(e.clientX, e.clientY);
    checkPhotoHit(pos.x, pos.y, false);

    if (!isDragging) return;
    const dx = e.clientX - lastX;
    if (Math.abs(dx) > 4) dragMoved = true;

    if (targetSpread > 0.5) {
      carouselScroll -= dx * 0.012;
      carouselScroll = Math.max(-0.3, Math.min(loadedPhotos.length - 0.7, carouselScroll));
      targetCarouselIdx = Math.max(0, Math.min(loadedPhotos.length - 1, Math.round(carouselScroll)));
    } else {
      velocityX = dx * 0.008;
      treeAngle += velocityX;
    }
    lastX = e.clientX;
  });

  window.addEventListener('mouseup', (e) => {
    if (isTouching || !isDragging) return;
    isDragging = false;

    if (!dragMoved) {
      const pos = getCanvasPos(e.clientX, e.clientY);
      checkPhotoHit(pos.x, pos.y, true);
    } else if (targetSpread > 0.5) {
      snapCarousel();
    }
  });

  window.addEventListener('mouseleave', () => {
    if (isDragging) {
      isDragging = false;
      if (targetSpread > 0.5) snapCarousel();
    }
  });

  treeCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      targetSpread = Math.min(1, targetSpread + 0.25);
    } else {
      targetSpread = Math.max(0, targetSpread - 0.25);
    }
  }, { passive: false });

  treeCanvas.addEventListener('dblclick', () => {
    targetSpread = targetSpread > 0.5 ? 0 : 1;
    playBellSound();
  });

  window.addEventListener('keydown', (e) => {
    if (targetSpread > 0.5 && loadedPhotos.length > 0) {
      if (e.key === 'ArrowLeft') {
        targetCarouselIdx = Math.max(0, targetCarouselIdx - 1);
        playBellSound();
      } else if (e.key === 'ArrowRight') {
        targetCarouselIdx = Math.min(loadedPhotos.length - 1, targetCarouselIdx + 1);
        playBellSound();
      }
    }
  });

  let touchStartPos = { x: 0, y: 0 };

  treeCanvas.addEventListener('touchstart', (e) => {
    isTouching = true;
    if (e.touches.length === 1) {
      isDragging = true;
      dragMoved = false;
      lastX = e.touches[0].clientX;
      touchStartPos = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else if (e.touches.length === 2) {
      isDragging = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      initialPinchDist = Math.hypot(dx, dy);
    }
  }, { passive: false });

  treeCanvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches.length === 1 && isDragging) {
      const dx = e.touches[0].clientX - lastX;
      if (Math.abs(e.touches[0].clientX - touchStartPos.x) > 18) {
        dragMoved = true;
      }

      if (targetSpread > 0.5) {
        carouselScroll -= dx * 0.015;
        carouselScroll = Math.max(-0.3, Math.min(loadedPhotos.length - 0.7, carouselScroll));
        targetCarouselIdx = Math.max(0, Math.min(loadedPhotos.length - 1, Math.round(carouselScroll)));
      } else {
        velocityX = dx * 0.01;
        treeAngle += velocityX;
      }
      lastX = e.touches[0].clientX;
    } else if (e.touches.length === 2 && initialPinchDist) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const diff = (currentDist - initialPinchDist) / 120;
      targetSpread = Math.max(0, Math.min(1, targetSpread + diff));
      initialPinchDist = currentDist;
    }
  }, { passive: false });

  treeCanvas.addEventListener('touchend', (e) => {
    if (isDragging) {
      if (!dragMoved && e.changedTouches.length === 1) {
        const pos = getCanvasPos(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        checkPhotoHit(pos.x, pos.y, true);
      } else if (targetSpread > 0.5) {
        snapCarousel();
      }
    }
    isDragging = false;
    initialPinchDist = null;
    setTimeout(() => { isTouching = false; }, 300);
  });

  function drawTree() {
    ctx.clearRect(0, 0, treeCanvas.width, treeCanvas.height);

    currentSpread += (targetSpread - currentSpread) * 0.08;

    const modalEl = document.getElementById('photo-modal');
    const isPhotoModalOpen = modalEl && !modalEl.classList.contains('hidden');
    if (targetSpread > 0.5 && !isDragging && !isPhotoModalOpen && loadedPhotos.length > 1) {
      const now = Date.now();
      if (lastAutoSlideTime === 0) {
        lastAutoSlideTime = now;
      } else if (now - lastAutoSlideTime >= autoSlideDelay) {
        targetCarouselIdx = (targetCarouselIdx + 1) % loadedPhotos.length;
        lastAutoSlideTime = now;
      }
    } else {
      lastAutoSlideTime = Date.now();
    }

    if (!isDragging) {
      carouselScroll += (targetCarouselIdx - carouselScroll) * 0.14;
      treeAngle += velocityX;
      velocityX += (0.012 - velocityX) * 0.05;
    }

    const cx = treeCanvas.width / 2;
    const cy = treeCanvas.height - 65;
    const height = 410;
    const maxRadius = 160;

    const baseGlowAlpha = 1 - currentSpread * 0.7;
    const shadowGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 120);
    shadowGrad.addColorStop(0, `rgba(0, 180, 255, ${0.4 * baseGlowAlpha})`);
    shadowGrad.addColorStop(0.5, `rgba(255, 215, 0, ${0.2 * baseGlowAlpha})`);
    shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 120, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1. 繪製粒子
    particles.forEach(p => {
      const treeY = -p.progress * height;
      const radius = (1 - p.progress) * maxRadius;
      const angle = p.baseAngle + treeAngle;
      const treeX = Math.cos(angle) * radius;
      const treeZ = Math.sin(angle) * radius;

      const rotScatterX = p.scatterX * Math.cos(treeAngle * 0.5) - p.scatterZ * Math.sin(treeAngle * 0.5);
      const rotScatterZ = p.scatterX * Math.sin(treeAngle * 0.5) + p.scatterZ * Math.cos(treeAngle * 0.5);

      const x = cx + treeX * (1 - currentSpread) + rotScatterX * currentSpread;
      const y = cy + treeY * (1 - currentSpread) + p.scatterY * currentSpread;
      const z = treeZ * (1 - currentSpread) + rotScatterZ * currentSpread;

      const size = Math.max(0.9, (1.7 + (z / maxRadius) * 0.8) * (1.2 - p.progress * 0.3));
      const alpha = Math.max(0.25, Math.min(1, 0.6 + (z / maxRadius) * 0.4));

      ctx.beginPath();
      ctx.arc(x, y, size * 2.1, 0, Math.PI * 2);
      if (p.colorType === 'white') {
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.22})`;
      } else if (p.colorType === 'blue') {
        ctx.fillStyle = `rgba(0, 212, 255, ${alpha * 0.22})`;
      } else {
        ctx.fillStyle = `rgba(255, 215, 0, ${alpha * 0.22})`;
      }
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      if (p.colorType === 'white') {
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      } else if (p.colorType === 'blue') {
        ctx.fillStyle = `rgba(135, 206, 250, ${alpha})`;
      } else {
        ctx.fillStyle = `rgba(255, 215, 0, ${alpha})`;
      }
      ctx.fill();
    });

    // 2. 繪製照片
    const count = loadedPhotos.length;
    const treePhotoSize = count > 12 ? 22 : (count > 7 ? 25 : 28);
    const galleryCenterY = cy - height * 0.52;

    const renderList = loadedPhotos.map((photo, index) => {
      const treeY = -photo.progress * height;
      const radius = (1 - photo.progress) * (maxRadius * 0.92);
      const angle = photo.baseAngle + treeAngle;
      const treeX = cx + Math.cos(angle) * radius;
      const treeScreenY = cy + treeY;
      const treeZ = Math.sin(angle) * radius;

      const offset = index - carouselScroll;
      const absOffset = Math.abs(offset);

      const sign = offset >= 0 ? 1 : -1;
      const galX = cx + sign * Math.pow(absOffset, 0.85) * 112;
      const galY = galleryCenterY;
      const galZ = 300 - absOffset * 55;

      const x = treeX * (1 - currentSpread) + galX * currentSpread;
      const y = treeScreenY * (1 - currentSpread) + galY * currentSpread;
      const z = treeZ * (1 - currentSpread) + galZ * currentSpread;

      return { photo, index, x, y, z, absOffset };
    }).sort((a, b) => a.z - b.z);

    renderList.forEach(({ photo, index, x, y, z, absOffset }) => {
      const isHovered = (index === hoverPhotoIndex);

      const treeDepthScale = 0.88 + (z / 220) * 0.2;
      const sTree = treePhotoSize * treeDepthScale;

      const centerCardSize = 128;
      const galScale = Math.max(0.32, Math.pow(0.76, absOffset));
      const sGal = centerCardSize * galScale;

      let finalSize = sTree * (1 - currentSpread) + sGal * currentSpread;
      if (isHovered && currentSpread < 0.5) finalSize *= 1.25;

      const galAlpha = absOffset > 3.2 ? 0 : Math.max(0.15, 1 - absOffset * 0.26);
      const alpha = 1 * (1 - currentSpread) + galAlpha * currentSpread;

      photo.isVisible = alpha > 0.05;
      if (!photo.isVisible) return;

      const imgRatio = (photo.natW && photo.natH) ? (photo.natW / photo.natH) : 1;
      let drawW = finalSize;
      let drawH = finalSize;
      if (imgRatio > 1) {
        drawH = finalSize / imgRatio;
      } else if (imgRatio < 1) {
        drawW = finalSize * imgRatio;
      }

      photo.screenX = x;
      photo.screenY = y;
      photo.screenW = drawW + 10;
      photo.screenH = drawH + 18;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);

      const isCenterFocus = currentSpread > 0.6 && absOffset < 0.45;
      const pad = Math.max(3, finalSize * 0.055);
      const bottomPad = Math.max(7, finalSize * 0.14);

      if (isCenterFocus || isHovered) {
        ctx.fillStyle = 'rgba(255, 215, 0, 0.35)';
        ctx.fillRect(-drawW / 2 - pad - 4, -drawH / 2 - pad - 4, drawW + pad * 2 + 8, drawH + pad + bottomPad + 8);
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-drawW / 2 - pad, -drawH / 2 - pad, drawW + pad * 2, drawH + pad + bottomPad);

      ctx.drawImage(photo.img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    });

    // 3. 樹頂閃耀星星（展開走廊時保持在上方，與照片拉開距離避免誤觸）
    const starY = cy - height * (1 - currentSpread * 0.02);
    const starScale = 1 - currentSpread * 0.25;
    const pulse = currentStep >= 3 ? (1 + Math.sin(Date.now() * 0.006) * 0.18) : 1;
    const hitRadius = currentSpread > 0.5 ? 60 : 85;
    starScreenPos = { x: cx, y: starY, radius: hitRadius };

    if (starHotspot) {
      starHotspot.style.top = `${starY - 55}px`;
    }

    const starGrad = ctx.createRadialGradient(cx, starY, 2, cx, starY, 40 * starScale * pulse);
    starGrad.addColorStop(0, '#ffffff');
    starGrad.addColorStop(0.2, '#ffe57f');
    starGrad.addColorStop(0.6, 'rgba(255, 215, 0, 0.6)');
    starGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = starGrad;
    ctx.beginPath();
    ctx.arc(cx, starY, 40 * starScale * pulse, 0, Math.PI * 2);
    ctx.fill();

    // 4. 散開走廊模式下顯示目前第幾張，並自動記錄已看過該張照片
    if (currentSpread > 0.7 && count > 0) {
      const currentIdx = Math.min(count - 1, Math.max(0, Math.round(carouselScroll)));
      checkAllPhotosViewed(currentIdx);

      ctx.save();
      ctx.globalAlpha = (currentSpread - 0.7) / 0.3;
      ctx.font = 'bold 14px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(`◀  ${currentIdx + 1} / ${count}  左右滑動切換・點擊放大  ▶`, cx, galleryCenterY + 115);
      ctx.restore();
    }

    requestAnimationFrame(drawTree);
  }
  drawTree();
}

// --- 3. 背景雪花系統 ---
const snowCanvas = document.getElementById('snow-canvas');
if (snowCanvas) {
  const sCtx = snowCanvas.getContext('2d');
  let flakes = [];
  let isSnowing = true;

  function resizeSnow() {
    snowCanvas.width = 1280;
    snowCanvas.height = 720;
  }
  window.addEventListener('resize', resizeSnow);
  resizeSnow();

  for (let i = 0; i < 110; i++) {
    flakes.push({
      x: Math.random() * snowCanvas.width,
      y: Math.random() * snowCanvas.height,
      r: Math.random() * 3.5 + 1,
      d: Math.random() * 1.2 + 0.5,
      opacity: Math.random() * 0.7 + 0.3,
      gold: Math.random() > 0.8
    });
  }

  function drawSnow() {
    sCtx.clearRect(0, 0, snowCanvas.width, snowCanvas.height);
    if (!isSnowing) return;

    flakes.forEach(f => {
      sCtx.beginPath();
      sCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      if (f.gold) {
        sCtx.fillStyle = `rgba(254, 240, 138, ${f.opacity})`;
      } else {
        sCtx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
      }
      sCtx.fill();

      f.y += f.d;
      f.x += Math.sin(f.y * 0.015) * 0.6;

      if (f.y > snowCanvas.height) {
        f.y = -10;
        f.x = Math.random() * snowCanvas.width;
      }
    });

    requestAnimationFrame(drawSnow);
  }
  drawSnow();

  const snowBtn = document.getElementById('snow-toggle-btn');
  if (snowBtn) {
    snowBtn.addEventListener('click', () => {
      isSnowing = !isSnowing;
      if (isSnowing) drawSnow();
    });
  }
}

// --- 4. 音效與音樂按鈕控制 ---
function playBellSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(987.77, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 1.2);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 1.2);
  } catch (e) {
    console.log("Audio play prevented");
  }
}

const musicBtn = document.getElementById('music-btn');
if (musicBtn) {
  musicBtn.addEventListener('click', () => {
    const isLetterOpen = letterModal && !letterModal.classList.contains('hidden');
    const activeAudio = isLetterOpen ? letterMusic : bgMusic;

    if (isPlayingMusic) {
      activeAudio.pause();
      musicBtn.textContent = '🎵 播放背景音樂';
    } else {
      activeAudio.play().then(() => {
        musicBtn.textContent = '⏸️ 暫停背景音樂';
      }).catch(err => console.log("Music play blocked", err));
    }
    isPlayingMusic = !isPlayingMusic;
  });
}

// --- 5. 禮物彈窗與拍立得照片彈窗邏輯 ---
const giftModal = document.getElementById('gift-modal');
const modalIcon = document.getElementById('modal-gift-icon');
const modalTitle = document.getElementById('modal-gift-title');
const modalDesc = document.getElementById('modal-gift-desc');
const closeModalBtn = document.getElementById('close-modal-btn');

document.querySelectorAll('.present').forEach(p => {
  p.addEventListener('click', () => {
    playBellSound();
    const index = p.getAttribute('data-gift');
    const data = giftsData[index];
    if (data) {
      if (modalIcon) modalIcon.textContent = data.icon;
      if (modalTitle) modalTitle.textContent = data.title;
      if (modalDesc) modalDesc.textContent = data.desc;
      if (giftModal) giftModal.classList.remove('hidden');
    }

    openedGifts.add(index);
    if (currentStep <= 1) {
      const remaining = giftsData.length - openedGifts.size;
      if (remaining > 0) {
        if (guideText) {
          guideText.textContent = `🎁 已拆開 ${openedGifts.size} / 3 個禮物，還有 ${remaining} 個禮物盒等妳拆開喔！`;
        }
      } else {
        updateGuide(2, '📸 禮物都拆完啦！接下來點擊樹身展開星海，或直接點擊照片看看吧 ✨');
      }
    }
  });
});

if (closeModalBtn) {
  closeModalBtn.addEventListener('click', () => {
    if (giftModal) giftModal.classList.add('hidden');
  });
}

const photoModal = document.getElementById('photo-modal');
const modalPhotoImg = document.getElementById('modal-photo-img');
const modalPhotoCaption = document.getElementById('modal-photo-caption');
const closePhotoBtn = document.getElementById('close-photo-btn');

function openPhotoModal(photoData) {
  isDragging = false;
  playBellSound();

  const modal = document.getElementById('photo-modal');
  const imgEl = document.getElementById('modal-photo-img');
  const capEl = document.getElementById('modal-photo-caption');

  if (imgEl && photoData) {
    imgEl.src = photoData.originalSrc || photoData.img.src;
  }
  if (capEl) {
    if (photoData && photoData.caption && photoData.caption.trim() !== '') {
      capEl.textContent = photoData.caption;
      capEl.style.display = 'block';
    } else {
      capEl.textContent = '';
      capEl.style.display = 'none';
    }
  }
  if (modal) {
    modal.classList.remove('hidden');
  }
}

function closePhotoModal() {
  if (photoModal) {
    photoModal.classList.add('hidden');
  }
}

if (closePhotoBtn) {
  closePhotoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closePhotoModal();
  });
}

if (photoModal) {
  photoModal.addEventListener('click', (e) => {
    if (e.target === photoModal) {
      closePhotoModal();
    }
  });
}

// --- 6. 點擊封面卡片觸發動畫流程 ---
const welcomeOverlay = document.getElementById('welcome-overlay');
const openCardBtn = document.getElementById('open-card-btn');
const presentsGroup = document.getElementById('presents-group');
const penguin = document.getElementById('santa-sleigh');

if (openCardBtn) {
  openCardBtn.addEventListener('click', () => {
    playBellSound();
    if (welcomeOverlay) welcomeOverlay.classList.add('fade-out');

    updateGuide(0, '🐧 小企鵝正在送禮物過來的路上，請稍候...');

    bgMusic.play().then(() => {
      isPlayingMusic = true;
      if (musicBtn) musicBtn.textContent = '⏸️ 暫停背景音樂';
    }).catch(err => console.log("Autoplay blocked:", err));

    // 預熱解鎖第二首信件音樂，確保平板瀏覽器不會阻擋後續切換播放
    letterMusic.volume = 0;
    letterMusic.play().then(() => {
      letterMusic.pause();
      letterMusic.currentTime = 0;
      letterMusic.volume = 1;
    }).catch(() => {});

    // 雙重保險顯示 3 個禮物盒（企鵝動畫結束或 4.8 秒時間到必定現身）
    const revealPresents = () => {
      if (presentsGroup && !presentsGroup.classList.contains('show-presents')) {
        presentsGroup.classList.add('show-presents');
        playBellSound();
        updateGuide(1, '🎁 禮物送達囉！點擊樹下的禮物盒拆開看看吧（共 3 個）');
      }
    };

    setTimeout(() => {
      if (penguin) {
        penguin.classList.add('walk-animation');
        penguin.addEventListener('animationend', revealPresents, { once: true });
      }
    }, 300);

    setTimeout(revealPresents, 4800);
  });
}

// --- 7. 螢幕等比例縮放引擎 ---
function fitScreenScale() {
  const winW = document.documentElement.clientWidth || window.innerWidth;
  const winH = document.documentElement.clientHeight || window.innerHeight;
  const baseHeight = 720;
  let baseWidth = winW > winH ? Math.max(1280, Math.round(baseHeight * (winW / winH))) : 1280;

  document.body.style.width = `${baseWidth}px`;
  document.body.style.minWidth = `${baseWidth}px`;
  document.body.style.height = `${baseHeight}px`;
  document.body.style.minHeight = `${baseHeight}px`;

  const sCanvas = document.getElementById('snow-canvas');
  if (sCanvas) {
    sCanvas.width = baseWidth;
    sCanvas.height = baseHeight;
  }

  const scale = Math.min(winW / baseWidth, winH / baseHeight);
  document.body.style.transform = `scale(${scale})`;
}

window.addEventListener('resize', fitScreenScale);
window.addEventListener('load', fitScreenScale);
fitScreenScale();
setTimeout(fitScreenScale, 100);
setTimeout(fitScreenScale, 500);