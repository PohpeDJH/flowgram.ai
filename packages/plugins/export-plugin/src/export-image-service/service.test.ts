/**
 * Copyright (c) 2025 Bytedance Ltd. and/or its affiliates
 * SPDX-License-Identifier: MIT
 */

import { afterEach, expect, it, vi } from 'vitest';
import { Container } from 'inversify';
import { FlowDocument } from '@flowgram.ai/document';

import { FlowExportImageService } from './service';
import { FlowDownloadFormat } from '../constant';

vi.mock('modern-screenshot', () => ({
  domToPng: vi.fn(),
  domToJpeg: vi.fn(),
  domToForeignObjectSvg: (
    layer: HTMLElement,
    { onCloneEachNode }: { onCloneEachNode: (node: HTMLElement) => void },
  ) => {
    const clone = layer.cloneNode(true) as HTMLElement;
    clone.querySelectorAll<HTMLElement>('.gedit-flow-activity-node').forEach(onCloneEachNode);
    onCloneEachNode(clone);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.append(clone);
    return svg;
  },
}));

afterEach(() => {
  document.body.replaceChildren();
});

it.each([1000, 800])(
  'crops fixed-layout nodes and lines to the same origin (viewBox %i)',
  async (size) => {
    document.body.innerHTML = `
    <div class="gedit-flow-nodes-layer">
      <div class="gedit-flow-activity-node" style="left: 105px; top: 85px"></div>
    </div>
    <div class="gedit-flow-lines-layer">
      <svg class="flow-lines-container" viewBox="0 0 ${size} ${size}"></svg>
    </div>`;
    const container = new Container();
    container.bind(FlowDocument).toConstantValue({
      layout: { name: 'fixed-layout' },
      getAllNodes: () => [
        {
          getData: () => ({
            bounds: { x: 105, y: 85, width: 200, height: 220 },
          }),
        },
      ],
    } as unknown as FlowDocument);
    container.bind(FlowExportImageService).toSelf();

    const url = await container.get(FlowExportImageService).export({
      format: FlowDownloadFormat.SVG,
      watermarkSVG: '',
    });
    const content = decodeURIComponent(url!.split(',')[1]);
    const clone = new DOMParser().parseFromString(content, 'image/svg+xml');
    const node = clone.querySelector<HTMLElement>('.gedit-flow-activity-node')!;
    const lines = clone.querySelector<HTMLElement>('.gedit-flow-lines-layer')!;
    expect(node.style.transform).toBe('translate(-47px, 53px)');
    expect(lines.style.transform).toBe(node.style.transform);
    expect(lines.style.left).toBe('0px');
    expect(lines.style.top).toBe('0px');
    expect(lines.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 1000 1000');
    expect(document.querySelector('.flow-lines-container')!.getAttribute('viewBox')).toBe(
      `0 0 ${size} ${size}`,
    );
  },
);
