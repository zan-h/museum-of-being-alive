import type { MediumContext, MediumId, MediumInstance } from '../types';
import { createFacetedRelicMedium } from './facetedRelic';
import { createLucidMemoryMedium } from './lucidMemory';
import { createDepthParallaxMedium } from './depthParallax';
import { createLidarCloudMedium } from './lidarCloud';
import { createLightSlitTotemMedium } from './lightSlitTotem';
import { createRuttEtraMedium } from './ruttEtra';
import { createGrayScottMedium } from './grayScott';
import { createCurlRibbonsMedium } from './curlRibbons';
import { createBayerPrismMedium } from './bayerPrism';
import { createSlitScanAsciiMedium } from './slitScanAscii';

export const MEDIUM_FACTORIES: Record<MediumId, (ctx: MediumContext) => MediumInstance> = {
  'faceted-relic': createFacetedRelicMedium,
  'lucid-memory': createLucidMemoryMedium,
  'depth-parallax': createDepthParallaxMedium,
  'lidar-cloud': createLidarCloudMedium,
  'light-slit-totem': createLightSlitTotemMedium,
  'rutt-etra': createRuttEtraMedium,
  'gray-scott': createGrayScottMedium,
  'curl-ribbons': createCurlRibbonsMedium,
  'bayer-prism': createBayerPrismMedium,
  'slit-scan-ascii': createSlitScanAsciiMedium,
};
