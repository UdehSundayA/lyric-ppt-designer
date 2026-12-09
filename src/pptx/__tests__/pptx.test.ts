import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  analyzeImageQuality,
  compute16x9CropRect,
  computeSnapPosition,
  encodeRgbaToPngDataUrl,
  getCompositionPresetById,
} from '@/backgrounds';
import {
  CURATED_THEMES,
  cloneFormatProfile,
  generateHarmonyPalette,
  getFormatPresetById,
} from '@/color';
import { generateSetlistPptx, resolveSongVisual, stripHash } from '@/pptx';
import { createDefaultService, createEmptySong } from '@/store/defaults';
import type { BackgroundAsset, OverlayImageItem } from '@/types';

function makeSolidPngAsset(id: string, name: string, rgba: [number, number, number, number]): BackgroundAsset {
  const w = 32;
  const h = 18;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    buf[i * 4] = rgba[0];
    buf[i * 4 + 1] = rgba[1];
    buf[i * 4 + 2] = rgba[2];
    buf[i * 4 + 3] = rgba[3];
  }
  const dataUrl = encodeRgbaToPngDataUrl(buf, w, h);
  const isBright = rgba[0] > 200 && rgba[1] > 200;
  return {
    id,
    name,
    mimeType: 'image/png',
    originalWidth: 1920,
    originalHeight: 1080,
    processedWidth: 1920,
    processedHeight: 1080,
    focusPoint: { x: 0.5, y: 0.5 },
    dataUrl,
    thumbnailDataUrl: dataUrl,
    fileSizeBytes: dataUrl.length,
    extractedPalette: isBright
      ? {
          ...CURATED_THEMES[4].palette,
          dominant: {
            role: 'dominant',
            hex: '#DCE2EB',
            oklch: { l: 0.9, c: 0.015, h: 250 },
          },
          lightest: {
            role: 'lightest',
            hex: '#F7F8FA',
            oklch: { l: 0.97, c: 0.005, h: 250 },
          },
        }
      : generateHarmonyPalette('#1C2D5A', 'complementary'),
    warnings: [],
    createdAt: Date.now(),
  };
}

describe('background crop & image quality checks', () => {
  it('computes 16:9 crop rects centered on focus points and clamped inside image bounds', () => {
    // Portrait 1000x2000 image -> 16:9 crop should be 1000x563
    const portrait = compute16x9CropRect(1000, 2000, { x: 0.5, y: 0.95 });
    expect(portrait.sw).toBe(1000);
    expect(portrait.sh).toBe(563);
    expect(portrait.sx).toBe(0);
    expect(portrait.sy + portrait.sh).toBeLessThanOrEqual(2000);

    // Ultrawide 3840x1080 -> 16:9 crop should be 1920x1080
    const wide = compute16x9CropRect(3840, 1080, { x: 0.1, y: 0.5 });
    expect(wide.sw).toBe(1920);
    expect(wide.sh).toBe(1080);
    expect(wide.sx).toBe(0);
  });

  it('flags low resolution and extreme aspect ratios', () => {
    const warnings = analyzeImageQuality(640, 1600);
    const codes = warnings.map((w) => w.code);
    expect(codes).toContain('LOW_RESOLUTION');
    expect(codes).toContain('EXTREME_ASPECT');
  });
});

describe('PPTX export & OOXML validation (4-song Youth Service)', () => {
  it('generates a clean, valid 4-song .pptx deck with editable text, separate overlays, and embedded theme palette', async () => {
    const brightBg = makeSolidPngAsset('bg-bright', 'Bright-Sanctuary.png', [240, 240, 235, 255]);
    const poolBg = makeSolidPngAsset('bg-pool-1', 'Evening-Stage.png', [26, 36, 82, 255]);

    const service = createDefaultService({
      title: 'Friday Night Alive',
      date: '2026-12-18',
      label: 'Youth Service',
      defaultLinesPerSlide: 2,
      textStyle: 'gold-glow',
      sharedBackgroundPoolIds: [poolBg.id],
      songs: [
        createEmptySong({
          title: 'This Is Amazing Grace',
          artist: 'Phil Wickham',
          category: 'Praise',
          colorVariationIndex: 0,
          backgroundMode: 'auto',
          rawLyrics: [
            '[Verse 1]',
            'Who breaks the power of sin and darkness',
            'Whose love is mighty and so much stronger',
            '',
            '[Chorus]',
            'This is amazing grace',
            'This is unfailing love',
          ].join('\n'),
        }),
        createEmptySong({
          title: 'Great Are You Lord',
          category: 'Worship',
          colorVariationIndex: 1,
          linesPerSlideOverride: 3,
          backgroundMode: 'auto',
          rawLyrics: [
            '[Chorus]',
            'It is Your breath in our lungs',
            'So we pour out our praise to You only across every generation and every nation forevermore',
            'Great are You Lord',
          ].join('\n'),
        }),
        createEmptySong({
          title: 'Way Maker',
          category: 'Worship',
          colorVariationIndex: 2,
          backgroundMode: 'image',
          backgroundAssetId: brightBg.id,
          rawLyrics: [
            '[Chorus]',
            'Way maker miracle worker',
            'Promise keeper light in the darkness',
          ].join('\n'),
        }),
        createEmptySong({
          title: 'Oceans',
          category: 'Special Song',
          colorVariationIndex: 3,
          backgroundMode: 'pool',
          rawLyrics: [
            '[Bridge]',
            'Spirit lead me where my trust is without borders',
            'Let me walk upon the waters',
          ].join('\n'),
        }),
      ],
    });

    const backgroundsById: Record<string, BackgroundAsset> = {
      [brightBg.id]: brightBg,
      [poolBg.id]: poolBg,
    };

    // Confirm consecutive auto songs receive distinct visuals
    const vis0 = resolveSongVisual({
      song: service.songs[0],
      songIndex: 0,
      service,
      backgroundsById,
      skipRasterize: true,
    });
    const vis1 = resolveSongVisual({
      song: service.songs[1],
      songIndex: 1,
      service,
      backgroundsById,
      skipRasterize: true,
    });
    expect(vis0.backgroundId).not.toBe(vis1.backgroundId);

    // Bright uploaded image triggers raised overlay + blur zone to keep >= 7:1 contrast
    const vis2 = resolveSongVisual({
      song: service.songs[2],
      songIndex: 2,
      service,
      backgroundsById,
      skipRasterize: true,
    });
    expect(vis2.readability.recommendedOverlayOpacity).toBeGreaterThan(0.5);
    expect(vis2.readability.needsBlurZone).toBe(true);
    expect(vis2.readability.lyricContrast).toBeGreaterThanOrEqual(7.0);

    // Export using fast 160x90 procedural render size for unit test speed
    const result = await generateSetlistPptx({
      service,
      backgroundsById,
      renderWidth: 160,
      renderHeight: 90,
    });

    expect(result.fileName).toBe('2026-12-18_Youth-Service.pptx');
    expect(result.songCount).toBe(4);
    // 1 service title slide + 4*(1 heading + lyric slides): Song1(2) + Song2(1) + Song3(1) + Song4(1) = 10 slides
    expect(result.slideCount).toBe(10);
    expect(result.warnings.some((w) => w.includes('Aloevera'))).toBe(true);

    const zipBytes = new Uint8Array(await result.blob.arrayBuffer());
    const zip = await JSZip.loadAsync(zipBytes);

    // Required OOXML archive structure
    expect(zip.file('[Content_Types].xml')).toBeTruthy();
    expect(zip.file('_rels/.rels')).toBeTruthy();
    expect(zip.file('ppt/presentation.xml')).toBeTruthy();
    expect(zip.file('ppt/theme/theme1.xml')).toBeTruthy();
    expect(zip.file('ppt/slideMasters/slideMaster1.xml')).toBeTruthy();

    for (let i = 1; i <= result.slideCount; i += 1) {
      expect(zip.file(`ppt/slides/slide${i}.xml`), `slide${i}.xml`).toBeTruthy();
      expect(zip.file(`ppt/slides/_rels/slide${i}.xml.rels`), `slide${i}.xml.rels`).toBeTruthy();
    }

    // Verify zero malformed XML attributes (NaN, undefined, null) across all XML files
    const xmlPaths = Object.keys(zip.files).filter((p) => p.endsWith('.xml') || p.endsWith('.rels'));
    for (const xmlPath of xmlPaths) {
      const content = await zip.file(xmlPath)!.async('string');
      expect(content.trimStart().startsWith('<?xml'), `${xmlPath} XML declaration`).toBe(true);
      expect(content).not.toMatch(/="NaN"|="undefined"|="null"/);
    }

    // Verify all embedded media files have valid PNG or JPEG signatures
    const mediaPaths = Object.keys(zip.files).filter(
      (p) => p.startsWith('ppt/media/') && !zip.files[p].dir,
    );
    expect(mediaPaths.length).toBeGreaterThanOrEqual(3);
    for (const mp of mediaPaths) {
      const bytes = await zip.file(mp)!.async('uint8array');
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      expect(isPng || isJpeg, `${mp} magic bytes`).toBe(true);
    }

    // Verify embedded theme palette inside ppt/theme/theme1.xml
    const themeXml = await zip.file('ppt/theme/theme1.xml')!.async('string');
    expect(themeXml).toContain('<a:clrScheme name="LyricPPT - Friday Night Alive">');
    expect(themeXml).toContain(stripHash(service.masterPalette.palette.accent.hex));
    expect(themeXml).toContain(stripHash(service.masterPalette.palette.dominant.hex));

    // Verify real editable text & separate overlay shapes inside slide XMLs
    const allSlideXml = await Promise.all(
      Array.from({ length: result.slideCount }, (_, idx) =>
        zip.file(`ppt/slides/slide${idx + 1}.xml`)!.async('string'),
      ),
    );
    const combinedSlides = allSlideXml.join('\n');
    expect(combinedSlides).toContain('Friday Night Alive');
    expect(combinedSlides).toContain('This Is Amazing Grace');
    expect(combinedSlides).toContain('Way maker miracle');
    expect(combinedSlides).toContain('Spirit lead me where my trust is without');
    // Overlay & blur shapes present as <p:sp> with <a:prstGeom prst="rect"> / "roundRect"
    expect(combinedSlides).toContain('prst="rect"');
    expect(combinedSlides).toContain('prst="roundRect"');
  });

  it('serializes PowerPoint Shape Options & Text Options (gradients, dashed borders, soft edges, reflections, ALL CAPS)', async () => {
    const metallic = cloneFormatProfile(getFormatPresetById('metallic-gold')!.profile);
    metallic.shape.line.dashStyle = 'dash';
    metallic.shape.softEdgePt = 8;
    metallic.shape.glow.enabled = true;
    metallic.heading.textBox.allCaps = true;
    metallic.heading.textBox.letterSpacingPt = 4;

    const service = createDefaultService({
      title: 'Format Showcase',
      date: '2026-12-09',
      label: 'Youth Service',
      formatProfile: metallic,
      songs: [
        createEmptySong({
          title: 'Way Maker',
          category: 'Worship',
          rawLyrics: '[Chorus]\nWay maker miracle worker\nPromise keeper light in the darkness',
        }),
      ],
    });

    const result = await generateSetlistPptx({
      service,
      backgroundsById: {},
      renderWidth: 160,
      renderHeight: 90,
    });

    const zipBytes = new Uint8Array(await result.blob.arrayBuffer());
    const zip = await JSZip.loadAsync(zipBytes);

    // Slide 2 = Song Heading Slide, Slide 3 = Lyric Slide
    const headingXml = await zip.file('ppt/slides/slide2.xml')!.async('string');
    const lyricXml = await zip.file('ppt/slides/slide3.xml')!.async('string');

    // Shape Options OOXML checks
    expect(lyricXml).toContain('name="LPD_DarkOverlay"');
    expect(lyricXml).toContain('<a:ln><a:noFill/></a:ln>');
    expect(lyricXml).toContain('name="LPD_BackdropCard"');
    expect(lyricXml).toContain('<a:gradFill>');
    expect(lyricXml).toContain('<a:prstDash val="dash"/>');
    expect(lyricXml).toContain('<a:softEdge rad=');
    expect(lyricXml).toContain('<a:glow rad=');

    // Text Options OOXML checks (Heading gradient + reflection + ALL CAPS + letter spacing)
    expect(headingXml).toContain('name="LPD_HeadingText"');
    expect(headingXml).toContain('<a:gradFill>');
    expect(headingXml).toContain('<a:reflection ');
    expect(headingXml).toContain('spc="400"');
    expect(headingXml).toContain('>WAY MAKER<');

    // Zero double-shadow check: text shapes must have NO <a:outerShdw> inside <p:spPr>
    const headingShapeMatch = headingXml.match(
      /<p:sp><p:nvSpPr><p:cNvPr[^>]*name="LPD_HeadingText"[^>]*>[\s\S]*?<\/p:sp>/,
    );
    expect(headingShapeMatch).toBeTruthy();
    const headingSpPr = headingShapeMatch![0].match(/<p:spPr>[\s\S]*?<\/p:spPr>/)![0];
    expect(headingSpPr).not.toContain('<a:outerShdw');
    expect(headingShapeMatch![0]).toContain('<a:rPr');
    expect(headingShapeMatch![0]).toContain('<a:outerShdw');

    // Real inch-scale EMU margins check (>= 45000 EMU for 0.08 in)
    const bodyPrMatch = headingShapeMatch![0].match(/<a:bodyPr[^>]*lIns="(\d+)"[^>]*tIns="(\d+)"/);
    expect(bodyPrMatch).toBeTruthy();
    expect(Number(bodyPrMatch![1])).toBeGreaterThanOrEqual(45000);
    expect(Number(bodyPrMatch![2])).toBeGreaterThanOrEqual(45000);

    // Card containment check: LPD_LyricText horizontal bounds must sit strictly inside LPD_BackdropCard
    const cardBox = lyricXml.match(
      /<p:sp><p:nvSpPr><p:cNvPr[^>]*name="LPD_BackdropCard"[^>]*>[\s\S]*?<a:off x="(\d+)"[^>]*\/><a:ext cx="(\d+)"/,
    );
    const lyricBox = lyricXml.match(
      /<p:sp><p:nvSpPr><p:cNvPr[^>]*name="LPD_LyricText"[^>]*>[\s\S]*?<a:off x="(\d+)"[^>]*\/><a:ext cx="(\d+)"/,
    );
    expect(cardBox && lyricBox).toBeTruthy();
    const cardLeft = Number(cardBox![1]);
    const cardRight = cardLeft + Number(cardBox![2]);
    const lyricLeft = Number(lyricBox![1]);
    const lyricRight = lyricLeft + Number(lyricBox![2]);
    expect(lyricLeft).toBeGreaterThan(cardLeft);
    expect(lyricRight).toBeLessThan(cardRight);

    // Clean XML well-formedness across every generated XML file
    const xmlPaths = Object.keys(zip.files).filter((p) => p.endsWith('.xml') || p.endsWith('.rels'));
    for (const xmlPath of xmlPaths) {
      const content = await zip.file(xmlPath)!.async('string');
      expect(content).not.toMatch(/="NaN"|="undefined"|="null"/);
    }
  });

  it('inserts foreground pictures on top of the background in true z-order and honors custom text positioning', async () => {
    const tl = computeSnapPosition('top-left', 2, 1.5);
    const br = computeSnapPosition('bottom-right', 2, 1.5);
    const ctr = computeSnapPosition('center', 2, 1.5);
    expect(tl).toEqual({ xIn: 0.5, yIn: 0.5 });
    expect(br.xIn).toBeCloseTo(10.83, 1);
    expect(br.yIn).toBeCloseTo(5.5, 1);
    expect(ctr.xIn).toBeCloseTo(5.67, 1);

    const picAsset = makeSolidPngAsset('pic-sample', 'Logo.png', [240, 175, 55, 255]);
    const behindPic: OverlayImageItem = {
      id: 'ov-behind',
      name: 'Stage-Photo.png',
      dataUrl: picAsset.dataUrl,
      naturalWidth: 800,
      naturalHeight: 600,
      scope: 'all-slides',
      xIn: 0.65,
      yIn: 1.5,
      wIn: 3.8,
      hIn: 4.5,
      lockAspectRatio: true,
      rotationDeg: 0,
      opacityPct: 90,
      layer: 'above-bg-behind-text',
      frame: 'rounded',
      borderEnabled: true,
      borderColor: '#F2AE38',
      borderWidthPt: 2,
      shadowEnabled: true,
      createdAt: Date.now(),
    };
    const abovePic: OverlayImageItem = {
      id: 'ov-above',
      name: 'Youth-Badge.png',
      dataUrl: picAsset.dataUrl,
      naturalWidth: 400,
      naturalHeight: 400,
      scope: 'lyrics-only',
      xIn: 10.6,
      yIn: 0.45,
      wIn: 2.0,
      hIn: 2.0,
      lockAspectRatio: true,
      rotationDeg: 15,
      opacityPct: 80,
      layer: 'above-text',
      frame: 'circle',
      borderEnabled: true,
      borderColor: '#FFFFFF',
      borderWidthPt: 2,
      shadowEnabled: true,
      createdAt: Date.now(),
    };

    const splitPreset = getCompositionPresetById('text-right')!;
    const service = createDefaultService({
      title: 'Split Screen Service',
      date: '2026-12-09',
      overlayImages: [behindPic, abovePic],
      songs: [
        createEmptySong({
          title: 'Adonai',
          category: 'Worship',
          rawLyrics: '[Chorus]\nAdonai, Adonai\nYou reign on high',
        }),
      ],
    });
    service.layout.textPositioning = splitPreset.positioning;

    const result = await generateSetlistPptx({
      service,
      backgroundsById: {},
      renderWidth: 160,
      renderHeight: 90,
    });

    const zipBytes = new Uint8Array(await result.blob.arrayBuffer());
    const zip = await JSZip.loadAsync(zipBytes);
    const lyricXml = await zip.file('ppt/slides/slide3.xml')!.async('string');

    // Both foreground <p:pic> nodes exist with rounded/circle geometry, border, rotation, opacity
    expect(lyricXml).toContain('descr="LPD_PIC:ov-behind"');
    expect(lyricXml).toContain('descr="LPD_PIC:ov-above"');
    expect(lyricXml).toContain('prst="roundRect"');
    expect(lyricXml).toContain('prst="ellipse"');
    expect(lyricXml).toContain('<a:alphaModFix amt="80000"/>');
    expect(lyricXml).toContain('rot="900000"');
    expect(lyricXml).toContain('val="F2AE38"');

    // True z-order: behindPic BEFORE LPD_LyricText, abovePic AFTER LPD_LyricText
    const idxBehind = lyricXml.indexOf('descr="LPD_PIC:ov-behind"');
    const idxLyricText = lyricXml.indexOf('name="LPD_LyricText"');
    const idxAbove = lyricXml.indexOf('descr="LPD_PIC:ov-above"');
    expect(idxBehind).toBeGreaterThan(-1);
    expect(idxLyricText).toBeGreaterThan(idxBehind);
    expect(idxAbove).toBeGreaterThan(idxLyricText);

    // Custom text-right X coordinate (5.28 in -> ~4828032 EMU)
    const lyricXMatch = lyricXml.match(
      /<p:sp><p:nvSpPr><p:cNvPr[^>]*name="LPD_LyricText"[^>]*>[\s\S]*?<a:off x="(\d+)"/,
    );
    expect(lyricXMatch).toBeTruthy();
    expect(Number(lyricXMatch![1])).toBeGreaterThan(4500000);

    // Clean XML check
    const xmlPaths = Object.keys(zip.files).filter((p) => p.endsWith('.xml') || p.endsWith('.rels'));
    for (const xmlPath of xmlPaths) {
      const content = await zip.file(xmlPath)!.async('string');
      expect(content).not.toMatch(/="NaN"|="undefined"|="null"/);
    }
  });
});
