import { lazy, useState, useEffect } from 'react'
import { ENABLE_COMMERCE, ENABLE_AI_STUDIO } from './config/features'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import ToolSlot from './components/ToolSlot'
import HomeToolLinks from './components/HomeToolLinks'
import { TOOLS } from './site/lazyTools'
import ToolPage from './pages/ToolPage'
import { requestConvertMode } from './utils/convertModeBus'
import { mountAllTools } from './utils/toolMount'
import { trackLinks } from './utils/linkTracking'
import HomeEditorStrip from './components/HomeEditorStrip'
import HomeProStrip from './components/HomeProStrip'
import MadeByStrip from './components/MadeByStrip'
import HomeWhyLocal from './components/HomeWhyLocal'
import Footer from './components/Footer'
import Shop from './components/Shop'
import CartDrawer from './components/CartDrawer'
import SearchDrawer from './components/SearchDrawer'
import AccountDrawer from './components/AccountDrawer'
import DetailView from './components/DetailView'
import CheckoutDrawer from './components/CheckoutDrawer'
import ContactDrawer from './components/ContactDrawer'
import ProDialog from './pro/ProDialog'
import CheckoutWindow from './pro/CheckoutWindow'
import ProNudge from './pro/ProNudge'
import { findRoute } from './site/routes'
import ProPage from './pages/ProPage'
import { TermsPage, PrivacyPage, RefundsPage } from './pages/LegalPages'
import NotFoundPage from './pages/NotFoundPage'
import AboutPage from './pages/AboutPage'
import GuidesPage from './pages/GuidesPage'
import GuidePage from './pages/GuidePage'

const CONTENT_PAGE_COMPONENTS = { pro: ProPage, about: AboutPage, guides: GuidesPage, terms: TermsPage, privacy: PrivacyPage, refunds: RefundsPage }

// AI Studio is loaded on demand. This line reads the build-time constant directly (not the
// re-export from features.js) so the bundler sees a literal: with the flag off the import is
// removed and no AI Studio chunk is built; with it on, AI Studio gets its own chunk.
const StudioLab = __ENABLE_AI_STUDIO__ ? lazy(() => import('./components/StudioLab')) : null

// Each tool is its own chunk and only runs in the browser (see ToolSlot).
const { profile: { Component: LinkedInProfileMaker }, convert: { Component: ConvertAnything }, vector: { Component: VectorTool }, gif: { Component: AnimatedGifMaker } } = TOOLS

// Legacy anchor redirect map (trim.md Phase 2)
const LEGACY_ANCHOR_MAP = {
  '#studio-lab': { target: ENABLE_AI_STUDIO ? '#ai-studio' : '#profile-pic' },
  ...(!ENABLE_AI_STUDIO ? { '#ai-studio': { target: '#profile-pic' } } : {}),
  '#profile-photo-maker': { target: '#profile-pic' },
  '#converter-tools': { target: '#convert', convertMode: 'image' },
  '#image-compressor': { target: '#convert', convertMode: 'image', compress: true },
  '#pdf-compressor': { target: '#convert', convertMode: 'pdf' },
  '#json-lab': { target: '#convert', convertMode: 'data' },
  '#gif-maker': { target: '#gif' },
  '#vectorine': { target: '#vector' },
  '#collections': { target: '#made-by' },
  '#shop': { target: '#made-by' },
  '#ads': { target: '#made-by' },
  '#about': { target: '#made-by' },
  '#journal': { target: '#made-by' },
  '#services': { target: '#made-by' }
}

function App({ path = '/' }) {
  const route = findRoute(path)
  const isHome = route.kind === 'home'
  const [cart, setCart] = useState([])
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [isAccountOpen, setIsAccountOpen] = useState(false)
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false)
  const [isContactOpen, setIsContactOpen] = useState(false)
  const [isShopArchiveOpen, setIsShopArchiveOpen] = useState(false)
  const [activeDetailView, setActiveDetailView] = useState(null)
  const [theme, setTheme] = useState('dark')
  const [showScroll, setShowScroll] = useState(false)

  useEffect(() => {
    document.body.className = `${theme}-theme`
  }, [theme])

  useEffect(() => trackLinks(route), [route])

  // Redirect old anchors to the new single-page structure on load & hashchange
  useEffect(() => {
    if (!isHome) return undefined
    const applyLegacyRedirect = () => {
      const hash = window.location.hash?.toLowerCase()
      const mapping = hash ? LEGACY_ANCHOR_MAP[hash] : null
      if (!mapping) return

      window.history.replaceState(null, '', mapping.target)
      if (mapping.convertMode) {
        requestConvertMode({ mode: mapping.convertMode, compress: Boolean(mapping.compress) })
      }
      window.setTimeout(() => {
        const dest = document.querySelector(mapping.target)
        dest?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 60)
    }

    applyLegacyRedirect()
    window.addEventListener('hashchange', applyLegacyRedirect)
    return () => window.removeEventListener('hashchange', applyLegacyRedirect)
  }, [isHome])

  const handleSearchSelect = (item) => {
    setIsSearchOpen(false)
    if (item.kind === 'CONTENT') {
      setActiveDetailView(item)
      return
    }

    setActiveDetailView(null)
    // Pages with their own URL (guides, About) open directly. About stays a section on the home page.
    if (item.href && !(isHome && item.anchor)) {
      window.location.href = item.href
      return
    }
    const rawAnchor = item.anchor || '#top'
    const mapped = LEGACY_ANCHOR_MAP[rawAnchor.toLowerCase()]
    const finalAnchor = mapped ? mapped.target : rawAnchor

    // Sections live on the home page: from any other page, go there (legacy anchors still set Convert's mode).
    if (!isHome) {
      const modePage = { pdf: '/compress-pdf', data: '/json-to-csv' }[item.convertMode]
      window.location.href = modePage || (item.compress ? '/compress-image' : `/${rawAnchor === '#top' ? '' : rawAnchor}`)
      return
    }

    mountAllTools()
    if (mapped?.convertMode || item.convertMode) {
      requestConvertMode({
        mode: item.convertMode || mapped.convertMode,
        compress: Boolean(item.compress || mapped?.compress)
      })
    }

    window.setTimeout(() => {
      const destination = document.querySelector(finalAnchor)
      destination?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      window.dispatchEvent(new CustomEvent('rynell:search-navigate', {
        detail: { targetId: item.targetId, itemId: item.id, anchor: finalAnchor }
      }))
    }, 140)
  }

  useEffect(() => {
    const checkScrollTop = () => {
      if (!showScroll && window.scrollY > 400) {
        setShowScroll(true);
      } else if (showScroll && window.scrollY <= 400) {
        setShowScroll(false);
      }
    };
    window.addEventListener('scroll', checkScrollTop);
    return () => window.removeEventListener('scroll', checkScrollTop);
  }, [showScroll]);

  const addToCart = (item) => {
    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex(cartItem => cartItem.id === item.id && cartItem.size === item.size);
      if (existingIndex >= 0) {
        const newCart = [...prevCart];
        newCart[existingIndex] = { ...newCart[existingIndex], quantity: (newCart[existingIndex].quantity || 1) + 1 };
        return newCart;
      }
      return [...prevCart, { ...item, quantity: 1 }];
    });
    setIsCartOpen(true)
  }

  const updateCartQuantity = (index, delta) => {
    setCart((prevCart) => {
      const newCart = [...prevCart];
      const newQuantity = (newCart[index].quantity || 1) + delta;
      if (newQuantity <= 0) {
        return prevCart.filter((_, i) => i !== index);
      }
      newCart[index] = { ...newCart[index], quantity: newQuantity };
      return newCart;
    });
  }

  const removeFromCart = (indexToRemove) => {
    setCart((prevCart) => prevCart.filter((_, index) => index !== indexToRemove))
  }

  const handleCheckout = () => {
    setIsCartOpen(false);
    setIsCheckoutOpen(true);
  }

  const clearCart = () => {
    setCart([]);
  }

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className={`app ${theme}-theme`}>
      <button 
        className={`scroll-top-btn ${showScroll ? 'visible' : ''}`}
        onClick={scrollToTop}
        title="Back to top"
        aria-label="Back to top"
      >
        <i className="ph-bold ph-arrow-up" aria-hidden="true" />
      </button>

      <Navbar 
        cartCount={cart.reduce((total, item) => total + (item.quantity || 1), 0)} 
        onCartClick={() => setIsCartOpen(true)} 
        onSearchClick={() => setIsSearchOpen(true)}
        onAccountClick={() => setIsAccountOpen(true)}
        onContactClick={() => setIsContactOpen(true)}
        theme={theme} 
        setTheme={setTheme} 
      />

      {route.kind === 'page' && (() => {
        const Page = CONTENT_PAGE_COMPONENTS[route.page]
        return <Page route={route} onContactClick={() => setIsContactOpen(true)} />
      })()}
      {route.kind === 'not-found' && <NotFoundPage onSearchClick={() => setIsSearchOpen(true)} />}
      {route.kind === 'tool' && <ToolPage route={route} />}
      {route.kind === 'guide' && <GuidePage route={route} />}
      {isHome && (
      <main id="main">
        <Hero />
        <ToolSlot id="profile-pic" name="Profile Pic" about={TOOLS.profile.about} whenVisible prefetch={TOOLS.profile.load}>
          <LinkedInProfileMaker />
        </ToolSlot>
        <HomeToolLinks
          label="Profile Pic pages"
          links={[
            { href: '/profile-picture-maker', label: 'Profile picture maker' },
            { href: '/linkedin-profile-picture-frame', label: 'LinkedIn frame' },
            { href: '/open-to-work-frame', label: '#OpenToWork frame' },
            { href: '/hiring-frame', label: '#Hiring frame' },
            { href: '/instagram-profile-picture-frame', label: 'Instagram frame' },
            { href: '/profile-picture-size', label: 'Profile picture sizes' },
            { href: '/remove-background-profile-picture', label: 'Remove background' }
          ]}
        />
        <HomeEditorStrip />
        {ENABLE_AI_STUDIO && (
          <ToolSlot id="ai-studio" name="AI Studio">
            <StudioLab />
          </ToolSlot>
        )}
        <ToolSlot id="convert" name="Convert" about={TOOLS.convert.about} whenVisible prefetch={TOOLS.convert.load}>
          <ConvertAnything />
        </ToolSlot>
        <HomeToolLinks
          label="Popular conversions"
          links={[
            { href: '/convert', label: 'Convert anything' },
            { href: '/png-to-jpg', label: 'PNG to JPG' },
            { href: '/jpg-to-png', label: 'JPG to PNG' },
            { href: '/png-to-webp', label: 'PNG to WebP' },
            { href: '/webp-to-jpg', label: 'WebP to JPG' },
            { href: '/webp-to-png', label: 'WebP to PNG' },
            { href: '/svg-to-png', label: 'SVG to PNG' },
            { href: '/image-to-favicon', label: 'Image to favicon' },
            { href: '/compress-image', label: 'Compress image' },
            { href: '/compress-pdf', label: 'Compress PDF' },
            { href: '/json-to-csv', label: 'JSON to CSV' }
          ]}
        />
        <ToolSlot id="vector" name="Vector" about={TOOLS.vector.about} whenVisible prefetch={TOOLS.vector.load}>
          <VectorTool />
        </ToolSlot>
        <HomeToolLinks
          label="Vector trace pages"
          links={[
            { href: '/image-to-vector', label: 'Image to vector' },
            { href: '/png-to-svg', label: 'PNG to SVG' },
            { href: '/jpg-to-svg', label: 'JPG to SVG' }
          ]}
        />
        <ToolSlot id="gif" name="GIF Maker" about={TOOLS.gif.about} whenVisible prefetch={TOOLS.gif.load}>
          <AnimatedGifMaker />
        </ToolSlot>
        <HomeToolLinks
          label="GIF Maker page"
          links={[
            { href: '/gif-maker', label: 'Make an animated GIF' }
          ]}
        />
        <HomeProStrip />
        <HomeToolLinks
          label="Guides"
          links={[
            { href: '/guides/linkedin-profile-picture', label: 'The LinkedIn profile picture guide' },
            { href: '/guides/open-to-work-frame', label: 'The open-to-work frame, explained' },
            { href: '/guides/png-vs-svg', label: 'PNG vs SVG' },
            { href: '/guides/why-is-my-pdf-so-big', label: 'Why is my PDF so big?' },
            { href: '/guides', label: 'All guides' }
          ]}
        />
        <HomeWhyLocal />
        <MadeByStrip onContactClick={() => setIsContactOpen(true)} />
        {ENABLE_COMMERCE && (
          <Shop addToCart={addToCart} isArchiveOpen={isShopArchiveOpen} setIsArchiveOpen={setIsShopArchiveOpen} />
        )}
      </main>
      )}

      <Footer onContactClick={() => setIsContactOpen(true)} />

      {ENABLE_COMMERCE && (
        <CartDrawer 
          cart={cart} 
          isCartOpen={isCartOpen} 
          setIsCartOpen={setIsCartOpen} 
          removeFromCart={removeFromCart} 
          updateCartQuantity={updateCartQuantity}
          onCheckout={handleCheckout}
        />
      )}
      <SearchDrawer isOpen={isSearchOpen} setIsOpen={setIsSearchOpen} onSelect={handleSearchSelect} />
      {ENABLE_COMMERCE && (
        <AccountDrawer isOpen={isAccountOpen} setIsOpen={setIsAccountOpen} />
      )}
      <ContactDrawer isOpen={isContactOpen} setIsOpen={setIsContactOpen} />
      {ENABLE_COMMERCE && (
        <CheckoutDrawer isOpen={isCheckoutOpen} setIsOpen={setIsCheckoutOpen} cart={cart} clearCart={clearCart} />
      )}
      <ProDialog />
      <CheckoutWindow />
      <ProNudge />
      <DetailView 
        item={activeDetailView} 
        onClose={() => setActiveDetailView(null)} 
        addToCart={addToCart} 
        setItem={setActiveDetailView} 
        openShopArchive={() => setIsShopArchiveOpen(true)}
      />
    </div>
  )
}

export default App
