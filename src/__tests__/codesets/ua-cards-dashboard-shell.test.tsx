import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { CardsDashboardShell } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDashboardShell'
import { useCardsDashboardChrome } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsDashboardChrome'
import { getCardsAccent, getCardsThemePreset } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTheme'

describe('CardsDashboardShell', () => {
    it('renders the UA dashboard slots in a stable shell', () => {
        const activePreset = getCardsThemePreset('high-contrast')
        const activeAccent = getCardsAccent(activePreset, activePreset.defaultAccentId)

        render(
            <CardsDashboardShell
                theme="contrast"
                themeConfig={{
                    presetId: activePreset.id,
                    accentId: activeAccent.id,
                    headingFont: 'serif',
                }}
                activePreset={activePreset}
                activeAccent={activeAccent}
                header={<div data-testid="slot-header">header</div>}
                search={<div data-testid="slot-search">search</div>}
                warning={<div data-testid="slot-warning">warning</div>}
                canvas={<div data-testid="slot-canvas">canvas</div>}
                sidebar={<div data-testid="slot-sidebar">sidebar</div>}
                dock={<div data-testid="slot-dock">dock</div>}
                modal={<div data-testid="slot-modal">modal</div>}
                overlay={<div data-testid="slot-overlay">overlay</div>}
                commandPalette={<div data-testid="slot-command">command</div>}
            />,
        )

        expect(screen.getByTestId('ua-cards-dashboard-shell').getAttribute('data-theme')).toBe('contrast')
        expect(screen.getByTestId('ua-cards-dashboard-shell').style.getPropertyValue('--color-root')).toBe('#040806')
        expect(screen.getByTestId('ua-cards-dashboard-shell').style.getPropertyValue('--glass-bg')).toBe('rgba(20, 20, 20, 0.8)')
        expect(screen.getByTestId('ua-cards-dashboard-shell').style.getPropertyValue('--ua-root')).toBe('#040806')
        expect(screen.getByTestId('ua-cards-dashboard-main').textContent).toBe('canvassidebar')
        expect(screen.getByTestId('ua-cards-dashboard-graph-stage').textContent).toBe('canvas')
        expect(screen.getByTestId('ua-cards-dashboard-sidebar-stage').textContent).toBe('sidebar')
        expect(screen.getByTestId('slot-header')).toBeTruthy()
        expect(screen.getByTestId('slot-search')).toBeTruthy()
        expect(screen.getByTestId('slot-warning')).toBeTruthy()
        expect(screen.getByTestId('slot-dock')).toBeTruthy()
        expect(screen.getByTestId('slot-modal')).toBeTruthy()
        expect(screen.getByTestId('slot-overlay')).toBeTruthy()
        expect(screen.getByTestId('slot-command')).toBeTruthy()
    })
})

describe('useCardsDashboardChrome', () => {
    beforeEach(() => {
        window.localStorage.clear()
    })

    it('centralizes dashboard chrome state and theme persistence', () => {
        render(<ChromeProbe />)

        expect(screen.getByTestId('chrome-state').textContent).toBe('dark:false:false:false')

        fireEvent.click(screen.getByText('help'))
        fireEvent.click(screen.getByText('command'))
        fireEvent.click(screen.getByText('export'))
        fireEvent.click(screen.getByText('light'))

        expect(screen.getByTestId('chrome-state').textContent).toBe('light:true:true:true')
        expect(JSON.parse(window.localStorage.getItem('code-scalpel-cards-theme') ?? '{}')).toMatchObject({
            presetId: 'light-minimal',
        })

        fireEvent.click(screen.getByText('close-help'))
        fireEvent.click(screen.getByText('close-command'))
        fireEvent.click(screen.getByText('close-export'))

        expect(screen.getByTestId('chrome-state').textContent).toBe('light:false:false:false')
    })
})

function ChromeProbe() {
    const chrome = useCardsDashboardChrome()
    return (
        <div>
            <span data-testid="chrome-state">
                {chrome.theme}:{String(chrome.helpOpen)}:{String(chrome.commandPaletteOpen)}:{String(chrome.exportMenuOpen)}
            </span>
            <button type="button" onClick={chrome.openHelp}>help</button>
            <button type="button" onClick={chrome.closeHelp}>close-help</button>
            <button type="button" onClick={chrome.openCommandPalette}>command</button>
            <button type="button" onClick={chrome.closeCommandPalette}>close-command</button>
            <button type="button" onClick={() => chrome.setExportMenuOpen(true)}>export</button>
            <button type="button" onClick={() => chrome.setExportMenuOpen(false)}>close-export</button>
            <button type="button" onClick={() => chrome.setTheme('light')}>light</button>
        </div>
    )
}
