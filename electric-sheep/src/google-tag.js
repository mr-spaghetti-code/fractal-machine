// Inlined once in each hosted page by Vite. GA4 property 494626249,
// web stream 11403057516. Only the measurement ID belongs on the wire.
;(() => {
  if (
    !['https://www.fractalmachine.xyz', 'https://fractalmachine.xyz'].includes(location.origin) ||
    navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.fmTrack
  ) return

  const id = 'G-2KFWCXS1RE'
  window.dataLayer = window.dataLayer || []
  function gtag() {
    window.dataLayer.push(arguments)
  }
  window.gtag = gtag
  window.fmTrack = (event, fields) => gtag('event', event, { ...fields, send_to: id })
  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
  gtag('set', {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: location.origin + location.pathname,
    page_referrer: document.referrer.split(/[?#]/)[0],
  })
  // This stream's Google tag sends the initial page_view itself.
  gtag('js', new Date())
  const tag = document.createElement('script')
  tag.async = true
  tag.src = 'https://www.googletagmanager.com/gtm.js?id=' + id
  tag.onerror = () => { window.fmTrack = undefined }
  document.head.append(tag)
})()
