import { Children, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AiSummaryCard } from './AiSummaryCard';

// Test the stateless card's actual JSX output without loading native modules.
vi.mock('react-native', () => ({
  Text: 'Text', View: 'View', Pressable: 'Pressable', ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: (styles: unknown) => styles },
}));

function renderCard(summary?: string | null) {
  return Children.toArray(AiSummaryCard({ summary }).props.children) as ReactElement<{
    children: string; selectable?: boolean;
  }>[];
}

describe('AI summary card', () => {
  it('displays the API summary as selectable text', () => {
    const [heading, content] = renderCard('  This document describes the semester project.  ');
    expect(heading.props.children).toBe('AI summary');
    expect(content.props.children).toBe('This document describes the semester project.');
    expect(content.props.selectable).toBe(true);
  });
  it.each([undefined, null, '', ' \n '])('handles an unavailable summary (%s)', (summary) => {
    const [, content] = renderCard(summary);
    expect(content.props.children).toBe('No AI summary available yet. Try refreshing after processing.');
  });
  it('preserves paragraphs and renders markup as plain text', () => {
    const summary = 'First paragraph.\n\n<b>Second paragraph.</b>';
    expect(renderCard(summary)[1].props.children).toBe(summary);
  });
});
