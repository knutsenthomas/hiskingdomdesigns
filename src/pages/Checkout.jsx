import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Lock, Truck, Tag, Gift, AlertCircle, ChevronRight, PackageCheck } from 'lucide-react';
import { useCart, cartItemKey } from '@/contexts/CartContext';
import { motion, AnimatePresence } from 'framer-motion';
import { wixClient } from '@/lib/wix';
import useMeta from '@/hooks/useMeta';
import { useLanguage } from '@/contexts/LanguageContext';
import { getOptimizedWixImageUrl } from '@/lib/media';
import { reportCheckoutIncident } from '@/lib/incidentAlerts';
import CmsText from '@/components/CmsText';
import { formatStreetAddress, norwegianCheckoutRegions } from '@/lib/checkoutAddress';

// Countries the Wix delivery profile ships to by name (Norway, the Europe region, USA),
// plus a few common ones covered by the "Internasjonalt" region.
const SHIPPING_COUNTRIES = [
  'NO', 'SE', 'DK', 'FI', 'IS', 'FO', 'GL', 'AX', 'GB', 'IE', 'DE', 'NL', 'BE', 'LU', 'FR', 'CH', 'AT',
  'ES', 'PT', 'IT', 'GR', 'PL', 'CZ', 'SK', 'HU', 'SI', 'RO', 'BG', 'EE', 'LV', 'LT', 'ME', 'UA',
  'US', 'CA', 'AU', 'NZ', 'IL', 'ZA'
];

const countryName = (code, lang) => {
  try {
    return new Intl.DisplayNames([lang === 'no' ? 'nb' : (lang || 'nb')], { type: 'region' }).of(code) || code;
  } catch (e) {
    return code;
  }
};

const postalCodeIsComplete = (postalCode, country) => {
  const clean = (postalCode || '').trim();
  return country === 'NO' ? /^\d{4}$/.test(clean) : clean.length >= 3;
};

export default function Checkout() {
  const { t, translateProduct, formatPrice, localizedPath, language } = useLanguage();

  useMeta(
    t('cart.checkoutAndPayment') || 'Kasse & Betaling',
    'Fullfør din bestilling trygt og enkelt. Sikker betaling og rask levering fra His Kingdom Designs.'
  );

  const {
    cartItems,
    subtotal,
    shipping,
    total,
    appliedCoupon,
    couponError,
    isApplyingCoupon,
    applyCouponCode,
    removeCoupon,
    appliedGiftCard,
    giftCardError,
    isApplyingGiftCard,
    applyGiftCardCode,
    removeGiftCard,
    startCheckoutRedirect,
    isEstimated,
    isEstimating,
    shippingAddress,
    setShippingAddress,
    clearEstimation,
    estimateShippingAndTotals,
    estimatedRates,
    estimatedTax,
    selectedShippingRate,
    selectShippingRate,
    isItemUnavailable,
  } = useCart();

  // Contact and shipping form state
  const [formData, setFormData] = useState({
    email: '',
    phone: '',
    firstName: '',
    lastName: '',
    addressLine: '',
    subdivision: '',
    postalCode: '',
    city: '',
    country: 'NO',
    orderNotes: ''
  });

  const [formErrors, setFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [giftCardInput, setGiftCardInput] = useState('');
  const [, setIsMemberLoaded] = useState(false);

  // Debounce ref for postal code auto-estimation
  const debounceRef = useRef(null);

  // Reset redirect state on back navigation
  useEffect(() => {
    const handlePageShow = () => {
      setIsSubmitting(false);
      window.hkd_is_checking_out = false;
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  // Pre-fill user details from active member or local storage
  useEffect(() => {
    async function loadInitialData() {
      let email = '';
      let phone = '';
      let firstName = '';
      let lastName = '';
      let addressLine = '';
      let postalCode = '';
      let city = '';
      let subdivision = '';
      let country = '';

      if (wixClient.auth.loggedIn()) {
        try {
          const res = await wixClient.members.getCurrentMember({ fieldsets: ['FULL'] });
          const member = res?.member;
          if (member) {
            const contact = member.contactDetails || member.contact;
            email = member.loginEmail || contact?.emails?.[0] || '';
            phone = contact?.phones?.[0] || '';
            firstName = contact?.firstName || '';
            lastName = contact?.lastName || '';

            const addrObj = contact?.addresses?.[0];
            if (addrObj) {
              const addr = addrObj.address || addrObj;
              addressLine = formatStreetAddress(addr.streetAddress || addr.addressLine1 || addr.addressLine || addr.address);
              subdivision = addr.subdivision || '';
              postalCode = addr.postalCode || addr.zipCode || '';
              city = addr.city || '';
              country = SHIPPING_COUNTRIES.includes(addr.country) ? addr.country : '';
            }
          }
        } catch (err) {
          console.warn('Could not auto-fill checkout from Wix member:', err);
        }
      }

      // Fallbacks from storage
      if (!email) {
        try {
          email = sessionStorage.getItem('hkd-checkout-email') || localStorage.getItem('hkm-user-email') || '';
        } catch (e) {}
      }

      if (!addressLine && shippingAddress) {
        postalCode = shippingAddress.postalCode || postalCode;
        city = shippingAddress.city || city;
        addressLine = formatStreetAddress(shippingAddress.streetAddress || shippingAddress.addressLine);
        subdivision = shippingAddress.subdivision || subdivision;
        country = SHIPPING_COUNTRIES.includes(shippingAddress.country) ? shippingAddress.country : country;
      }

      setFormData(prev => ({
        ...prev,
        email: email || prev.email,
        phone: phone || prev.phone,
        firstName: firstName || prev.firstName,
        lastName: lastName || prev.lastName,
        addressLine: addressLine || prev.addressLine,
        postalCode: postalCode || prev.postalCode,
        city: city || prev.city,
        subdivision: subdivision || prev.subdivision,
        country: country || prev.country,
      }));

      setIsMemberLoaded(true);

      // Auto-trigger shipping estimate if postal code is present
      if (postalCodeIsComplete(postalCode, country || 'NO')) {
        estimateShippingAndTotals(postalCode, city, country || 'NO');
      }
    }

    loadInitialData();
  // Capture initial saved details once; rerunning would overwrite customer-entered fields.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle form field change
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    // Clear error for this field
    if (formErrors[name]) {
      setFormErrors(prev => ({ ...prev, [name]: '' }));
    }

    // Norwegian regions do not apply abroad; clear the choice when the country changes.
    if (name === 'country') {
      setFormData(prev => ({ ...prev, subdivision: '' }));
      // Shipping estimated for the previous country no longer applies.
      clearEstimation();
      setShippingAddress({ country: value });
      setFormErrors(prev => ({ ...prev, subdivision: '', postalCode: '' }));
    }

    // Auto calculate shipping once the postal code is complete (4 digits for Norway)
    if (name === 'postalCode' || name === 'country') {
      const country = name === 'country' ? value : (formData.country || 'NO');
      const cleanPostal = (name === 'postalCode' ? value : formData.postalCode).trim();
      if (postalCodeIsComplete(cleanPostal, country)) {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          estimateShippingAndTotals(cleanPostal, formData.city, country);
        }, 400);
      }
    }
  };

  // Validate form fields
  const validateForm = () => {
    const errors = {};
    if (!formData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = t('checkout.errEmail');
    }
    if (!formData.phone || formData.phone.trim().length < 8) {
      errors.phone = t('checkout.errPhone');
    }
    if (!formData.firstName || formData.firstName.trim().length < 2) {
      errors.firstName = t('checkout.errFirstName');
    }
    if (!formData.lastName || formData.lastName.trim().length < 2) {
      errors.lastName = t('checkout.errLastName');
    }
    if (!formData.addressLine || formData.addressLine.trim().length < 3) {
      errors.addressLine = t('checkout.errAddress');
    }
    if (!postalCodeIsComplete(formData.postalCode, formData.country)) {
      errors.postalCode = formData.country === 'NO' ? t('checkout.errPostalNo') : t('checkout.postalCodeInvalid');
    }
    if (!formData.city || formData.city.trim().length < 2) {
      errors.city = t('checkout.errCity');
    }
    if (formData.country === 'NO' && !formData.subdivision) errors.subdivision = t('checkout.regionRequired');
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Final checkout submission: sync to Wix and proceed to secure payment
  const handleSubmitOrder = async (e) => {
    if (e) e.preventDefault();
    if (cartItems.length === 0) return;

    if (!validateForm()) {
      setCheckoutError(t('checkout.errFillAll'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);
    setCheckoutError('');
    window.hkd_is_checking_out = true;

    try {
      // Save email for recovery
      try {
        sessionStorage.setItem('hkd-checkout-email', formData.email.trim());
      } catch (e) {}

      // Update shipping address state in context
      const fullShippingAddress = {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: formData.phone.trim(),
        addressLine: formData.addressLine.trim(),
        subdivision: formData.country === 'NO' ? formData.subdivision : '',
        postalCode: formData.postalCode.trim(),
        city: formData.city.trim(),
        country: formData.country || 'NO'
      };

      if (setShippingAddress) {
        setShippingAddress(fullShippingAddress);
      }

      // Start Wix checkout session with pre-filled buyer details
      const redirectUrl = await startCheckoutRedirect({
        returnUrl: window.location.origin + localizedPath('/checkout'),
        thankYouUrl: window.location.origin + localizedPath('/profile'),
        customBuyerEmail: formData.email.trim(),
        customShippingAddress: fullShippingAddress,
        customSelectedShippingRate: selectedShippingRate
      });

      if (redirectUrl) {
        window.location.href = redirectUrl;
      } else {
        throw Object.assign(new Error('Mottok ingen betalingslenke fra betalingssystemet.'), { i18nKey: 'checkout.errNoPaymentLink' });
      }
    } catch (err) {
      console.error('Checkout error on /checkout page:', err);
      reportCheckoutIncident({
        source: 'CheckoutPage',
        error: err,
        cartItems: cartItems
      });
      // Known errors carry a translation key; technical SDK errors get a general message.
      const userMessage = err?.i18nKey
        ? t(err.i18nKey, err.i18nParams || {})
        : t('checkout.errPaymentGeneric');
      setCheckoutError(userMessage);
      window.hkd_is_checking_out = false;
      setIsSubmitting(false);
    }
  };

  // If cart is empty
  if (cartItems.length === 0) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="bg-white/80 backdrop-blur border border-outline-variant/30 rounded-3xl p-12 shadow-sm space-y-6">
          <div className="w-16 h-16 mx-auto bg-parchment rounded-full flex items-center justify-center text-secondary">
            <PackageCheck size={32} />
          </div>
          <CmsText
            slug="checkout.emptyTitle"
            fallback="Handlekurven din er tom"
            as="h1"
            className="font-headline-md text-2xl font-bold text-onyx"
          />
          <CmsText
            slug="checkout.emptyDesc"
            fallback="Du har ingen varer i handlekurven. Utforsk kolleksjonene våre for å finne noe du liker!"
            as="p"
            className="text-secondary text-sm max-w-md mx-auto"
          />
          <div className="pt-4">
            <Link
              to={localizedPath('/products')}
              className="inline-flex items-center gap-2 bg-terracotta text-white px-8 py-3.5 rounded-xl font-bold uppercase tracking-wider text-xs hover:brightness-105 active:scale-95 transition-all shadow-md"
            >
              <ArrowLeft size={16} />
              <CmsText slug="checkout.continueShopping" fallback="Se produkter" as="span" />
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <motion.main 
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12"
      >
        {/* Navigation Breadcrumb */}
        <div className="mb-6 flex items-center gap-2 text-xs text-secondary font-medium">
          <Link 
            to={localizedPath('/cart')} 
            className="hover:text-onyx flex items-center gap-1 transition-colors"
          >
            <ArrowLeft size={14} />
            <CmsText slug="cart.backToCart" fallback="Handlekurv" as="span" />
          </Link>
          <ChevronRight size={14} className="opacity-40" />
          <CmsText slug="checkout.breadcrumb" fallback="Kasse & Betaling" as="span" className="text-onyx font-bold" />
        </div>

        {/* Page Title */}
        <div className="mb-8 border-b border-outline-variant/30 pb-6">
          <CmsText
            slug="checkout.title"
            fallback="Kasse & Betaling"
            as="h1"
            className="font-headline-lg text-2xl sm:text-3xl font-bold text-onyx tracking-tight"
          />
          <CmsText
            slug="checkout.subtitle"
            fallback="Fyll ut leveringsadresse for rask og trygg levering fra Norge."
            as="p"
            className="text-xs sm:text-sm text-secondary mt-1"
          />
        </div>

        {/* Global Error Banner */}
        {checkoutError && (
          <div className="mb-6 p-4 bg-red-50/90 border border-red-200 text-red-700 text-xs sm:text-sm rounded-2xl flex items-start gap-3 shadow-sm">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-bold block mb-0.5">Feil under bestilling:</span>
              <span>{checkoutError}</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Customer & Shipping Details (7 Cols) */}
          <section className="lg:col-span-7 space-y-6">
            
            {/* Step 1: Contact Info */}
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-outline-variant/40 p-6 sm:p-8 shadow-sm space-y-4">
              <div className="flex items-center gap-3 border-b border-outline-variant/20 pb-4">
                <span className="w-7 h-7 rounded-full bg-terracotta/10 text-terracotta font-bold text-xs flex items-center justify-center">
                  1
                </span>
                <CmsText slug="checkout.contactHeader" fallback="Kontaktinformasjon" as="h2" className="font-headline-sm text-base sm:text-lg font-bold text-onyx" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1 sm:col-span-1">
                  <label className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    <CmsText slug="checkout.emailLabel" fallback="E-postadresse *" as="span" />
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="navn@epost.no"
                    required
                    className={`w-full bg-slate-50 border px-4 py-3 rounded-xl text-xs text-onyx placeholder:text-secondary/50 focus:outline-none focus:ring-2 focus:ring-terracotta/40 transition-all ${
                      formErrors.email ? 'border-red-500 bg-red-50/20' : 'border-outline-variant/50 focus:border-terracotta'
                    }`}
                  />
                  {formErrors.email && (
                    <span className="text-[11px] text-red-600 font-medium block">{formErrors.email}</span>
                  )}
                </div>

                <div className="space-y-1 sm:col-span-1">
                  <label className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    <CmsText slug="checkout.phoneLabel" fallback="Mobilnummer *" as="span" />
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                    placeholder="+47 900 00 000"
                    required
                    className={`w-full bg-slate-50 border px-4 py-3 rounded-xl text-xs text-onyx placeholder:text-secondary/50 focus:outline-none focus:ring-2 focus:ring-terracotta/40 transition-all ${
                      formErrors.phone ? 'border-red-500 bg-red-50/20' : 'border-outline-variant/50 focus:border-terracotta'
                    }`}
                  />
                  {formErrors.phone && (
                    <span className="text-[11px] text-red-600 font-medium block">{formErrors.phone}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Step 2: Shipping Address */}
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-outline-variant/40 p-6 sm:p-8 shadow-sm space-y-4">
              <div className="flex items-center gap-3 border-b border-outline-variant/20 pb-4">
                <span className="w-7 h-7 rounded-full bg-terracotta/10 text-terracotta font-bold text-xs flex items-center justify-center">
                  2
                </span>
                <CmsText slug="checkout.shippingHeader" fallback="Leveringsadresse" as="h2" className="font-headline-sm text-base sm:text-lg font-bold text-onyx" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    <CmsText slug="checkout.firstNameLabel" fallback="Fornavn *" as="span" />
                  </label>
                  <input
                    type="text"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleInputChange}
                    placeholder="Ola"
                    required
                    className={`w-full bg-slate-50 border px-4 py-3 rounded-xl text-xs text-onyx placeholder:text-secondary/50 focus:outline-none focus:ring-2 focus:ring-terracotta/40 transition-all ${
                      formErrors.firstName ? 'border-red-500 bg-red-50/20' : 'border-outline-variant/50 focus:border-terracotta'
                    }`}
                  />
                  {formErrors.firstName && (
                    <span className="text-[11px] text-red-600 font-medium block">{formErrors.firstName}</span>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    <CmsText slug="checkout.lastNameLabel" fallback="Etternavn *" as="span" />
                  </label>
                  <input
                    type="text"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleInputChange}
                    placeholder="Nordmann"
                    required
                    className={`w-full bg-slate-50 border px-4 py-3 rounded-xl text-xs text-onyx placeholder:text-secondary/50 focus:outline-none focus:ring-2 focus:ring-terracotta/40 transition-all ${
                      formErrors.lastName ? 'border-red-500 bg-red-50/20' : 'border-outline-variant/50 focus:border-terracotta'
                    }`}
                  />
                  {formErrors.lastName && (
                    <span className="text-[11px] text-red-600 font-medium block">{formErrors.lastName}</span>
                  )}
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    <CmsText slug="checkout.addressLabel" fallback="Gateadresse *" as="span" />
                  </label>
                  <input
                    type="text"
                    name="addressLine"
                    value={formData.addressLine}
                    onChange={handleInputChange}
                    placeholder="Storgata 1"
                    required
                    className={`w-full bg-slate-50 border px-4 py-3 rounded-xl text-xs text-onyx placeholder:text-secondary/50 focus:outline-none focus:ring-2 focus:ring-terracotta/40 transition-all ${
                      formErrors.addressLine ? 'border-red-500 bg-red-50/20' : 'border-outline-variant/50 focus:border-terracotta'
                    }`}
                  />
                  {formErrors.addressLine && (
                    <span className="text-[11px] text-red-600 font-medium block">{formErrors.addressLine}</span>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    <CmsText slug="checkout.postalCodeLabel" fallback="Postnummer *" as="span" />
                  </label>
                  <input
                    type="text"
                    name="postalCode"
                    value={formData.postalCode}
                    onChange={handleInputChange}
                    placeholder={formData.country === 'NO' ? '0150' : ''}
                    maxLength={formData.country === 'NO' ? 4 : 10}
                    autoComplete="postal-code"
                    required
                    className={`w-full bg-slate-50 border px-4 py-3 rounded-xl text-xs text-onyx placeholder:text-secondary/50 focus:outline-none focus:ring-2 focus:ring-terracotta/40 transition-all ${
                      formErrors.postalCode ? 'border-red-500 bg-red-50/20' : 'border-outline-variant/50 focus:border-terracotta'
                    }`}
                  />
                  {formErrors.postalCode && (
                    <span className="text-[11px] text-red-600 font-medium block">{formErrors.postalCode}</span>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    <CmsText slug="checkout.cityLabel" fallback="Poststed *" as="span" />
                  </label>
                  <input
                    type="text"
                    name="city"
                    value={formData.city}
                    onChange={handleInputChange}
                    placeholder="Oslo"
                    required
                    className={`w-full bg-slate-50 border px-4 py-3 rounded-xl text-xs text-onyx placeholder:text-secondary/50 focus:outline-none focus:ring-2 focus:ring-terracotta/40 transition-all ${
                      formErrors.city ? 'border-red-500 bg-red-50/20' : 'border-outline-variant/50 focus:border-terracotta'
                    }`}
                  />
                  {formErrors.city && (
                    <span className="text-[11px] text-red-600 font-medium block">{formErrors.city}</span>
                  )}
                </div>

                {formData.country === 'NO' && (
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="checkout-subdivision" className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    {t('checkout.regionLabel')}
                  </label>
                  <select
                    id="checkout-subdivision" name="subdivision" value={formData.subdivision}
                    onChange={handleInputChange} required autoComplete="address-level1"
                    className="w-full bg-slate-50 border border-outline-variant/50 px-4 py-3 rounded-xl text-xs text-onyx focus:outline-none focus:ring-2 focus:ring-terracotta/40"
                  >
                    <option value="">{t('checkout.regionPlaceholder')}</option>
                    {norwegianCheckoutRegions.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                  {formErrors.subdivision && <span className="text-[11px] text-red-600 font-medium block">{formErrors.subdivision}</span>}
                </div>
                )}

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-onyx uppercase tracking-wider">
                    <CmsText slug="checkout.countryLabel" fallback="Land" as="span" />
                  </label>
                  <select
                    name="country"
                    value={formData.country}
                    onChange={handleInputChange}
                    className="w-full bg-slate-50 border border-outline-variant/50 px-4 py-3 rounded-xl text-xs text-onyx focus:outline-none focus:ring-2 focus:ring-terracotta/40"
                  >
                    {SHIPPING_COUNTRIES.map(code => (
                      <option key={code} value={code}>{countryName(code, language)}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Step 3: Shipping Method */}
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-outline-variant/40 p-6 sm:p-8 shadow-sm space-y-4">
              <div className="flex items-center gap-3 border-b border-outline-variant/20 pb-4">
                <span className="w-7 h-7 rounded-full bg-terracotta/10 text-terracotta font-bold text-xs flex items-center justify-center">
                  3
                </span>
                <CmsText slug="checkout.shippingMethodHeader" fallback="Fraktmetode" as="h2" className="font-headline-sm text-base sm:text-lg font-bold text-onyx" />
              </div>

              {isEstimating ? (
                <div className="py-6 flex items-center justify-center gap-3 text-secondary text-xs">
                  <div className="w-4 h-4 border-2 border-terracotta border-t-transparent rounded-full animate-spin"></div>
                  <span>Beregner tilgjengelige fraktmetoder...</span>
                </div>
              ) : estimatedRates && estimatedRates.length > 0 ? (
                <div className="space-y-2.5 pt-2">
                  {estimatedRates.map((rate) => {
                    const isSelected = selectedShippingRate?.code === rate.code;
                    return (
                      <div
                        key={rate.code}
                        onClick={() => selectShippingRate(rate.code)}
                        className={`p-4 border rounded-2xl flex items-center justify-between text-xs cursor-pointer transition-all select-none ${
                          isSelected
                            ? 'border-[#1B4965] bg-[#1B4965]/5 font-semibold text-onyx ring-1 ring-[#1B4965]'
                            : 'border-outline-variant/40 hover:border-[#1B4965]/30 bg-slate-50 text-secondary'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            isSelected ? 'border-[#1B4965] bg-[#1B4965]' : 'border-slate-300'
                          }`}>
                            {isSelected && <div className="w-1.5 h-1.5 bg-white rounded-full"></div>}
                          </div>
                          <div>
                            <span className="font-bold block text-onyx text-sm">{rate.title}</span>
                            {rate.deliveryTime && (
                              <span className="text-[11px] text-secondary/80">
                                {t('cart.estimatedDelivery', { time: rate.deliveryTime }) || `Forventet levering: ${rate.deliveryTime}`}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-bold text-terracotta text-sm">
                          {rate.cost === 0 ? (t('cart.free') || 'Gratis') : formatPrice(rate.cost)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 bg-slate-50 rounded-xl text-xs text-secondary leading-relaxed border border-slate-200/50">
                  <p>
                    {postalCodeIsComplete(formData.postalCode, formData.country)
                      ? t('checkout.shippingAuto')
                      : t('checkout.shippingEnterPostal')}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* RIGHT COLUMN: Order Summary & Pay Button (5 Cols) */}
          <aside className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-outline-variant/40 p-6 sm:p-8 shadow-sm space-y-6 sticky top-24">
              <CmsText
                slug="checkout.summaryHeader"
                fallback="Ordresammendrag"
                as="h2"
                className="font-headline-sm text-lg font-bold text-onyx border-b border-outline-variant/20 pb-4"
              />

              {/* Items List */}
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {cartItems.map((item) => {
                  const translated = translateProduct(item);
                  return (
                    <div key={cartItemKey(item)} className={`flex items-center gap-3.5 py-2 border-b border-slate-100 last:border-0 ${isItemUnavailable(item) ? 'opacity-60' : ''}`}>
                      <div className="relative w-14 h-14 bg-parchment rounded-xl overflow-hidden shrink-0 border border-slate-200/50">
                        {item.image ? (
                          <img
                            src={getOptimizedWixImageUrl(item.image, 120, 120)}
                            alt={translated.name}
                            width={56}
                            height={56}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-secondary/40 text-[10px]">
                            Ingen bilde
                          </div>
                        )}
                        <span className="absolute -top-1.5 -right-1.5 bg-terracotta text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center shadow">
                          {item.quantity}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-xs text-onyx truncate">
                          {translated.name}
                        </h3>
                        <div className="text-[10px] text-secondary flex flex-wrap gap-x-2">
                          {item.selectedSize && <span>Str: {item.selectedSize}</span>}
                          {item.selectedColor && <span>Farge: {item.selectedColor}</span>}
                        </div>
                        {isItemUnavailable(item) && (
                          <p className="text-[10px] font-semibold text-red-600 mt-0.5">{t('cart.itemUnavailable')}</p>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-bold text-xs text-onyx">
                          {formatPrice(item.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Coupon Code Section */}
              <div className="pt-2 border-t border-outline-variant/20 space-y-3">
                {appliedCoupon ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-emerald-800 font-bold">
                      <Tag size={14} />
                      <span>{appliedCoupon.code} (-{formatPrice(appliedCoupon.discount)})</span>
                    </div>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="text-[11px] text-red-600 hover:underline font-semibold"
                    >
                      Fjern
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder={t('cart.couponPlaceholder') || 'Rabattkode'}
                      className="flex-1 bg-slate-50 border border-outline-variant/50 px-3.5 py-2.5 rounded-xl text-xs text-onyx uppercase focus:outline-none focus:border-terracotta"
                    />
                    <button
                      type="button"
                      disabled={!couponInput.trim() || isApplyingCoupon}
                      onClick={() => {
                        applyCouponCode(couponInput);
                        setCouponInput('');
                      }}
                      className="bg-onyx hover:bg-onyx/90 active:scale-95 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                    >
                      {isApplyingCoupon ? '...' : <CmsText slug="cart.apply" fallback="Bruk" as="span" />}
                    </button>
                  </div>
                )}
                {couponError && (
                  <span className="text-[11px] text-red-600 block">{couponError}</span>
                )}
              </div>

              {/* Gift Card Section */}
              <div className="space-y-3">
                {appliedGiftCard ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-emerald-800 font-bold">
                      <Gift size={14} />
                      <span>Gavekort (-{formatPrice(appliedGiftCard.amount)})</span>
                    </div>
                    <button
                      type="button"
                      onClick={removeGiftCard}
                      className="text-[11px] text-red-600 hover:underline font-semibold"
                    >
                      Fjern
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={giftCardInput}
                      onChange={(e) => setGiftCardInput(e.target.value)}
                      placeholder={t('cart.giftCardPlaceholder') || 'Gavekortkode'}
                      className="flex-1 bg-slate-50 border border-outline-variant/50 px-3.5 py-2.5 rounded-xl text-xs text-onyx uppercase focus:outline-none focus:border-terracotta"
                    />
                    <button
                      type="button"
                      disabled={!giftCardInput.trim() || isApplyingGiftCard}
                      onClick={() => {
                        applyGiftCardCode(giftCardInput);
                        setGiftCardInput('');
                      }}
                      className="bg-onyx hover:bg-onyx/90 active:scale-95 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                    >
                      {isApplyingGiftCard ? '...' : <CmsText slug="cart.applyGiftCard" fallback="Bruk" as="span" />}
                    </button>
                  </div>
                )}
                {giftCardError && (
                  <span className="text-[11px] text-red-600 block">{giftCardError}</span>
                )}
              </div>

              {/* Price Calculation Lines */}
              <div className="space-y-2.5 pt-4 border-t border-outline-variant/20 text-xs">
                <div className="flex justify-between text-secondary">
                  <CmsText slug="cart.subtotal" fallback="Subtotal" as="span" />
                  <span className="font-semibold text-onyx">{formatPrice(subtotal)}</span>
                </div>

                {appliedCoupon && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <CmsText slug="cart.discount" fallback="Rabatt" as="span" />
                    <span>-{formatPrice(appliedCoupon.discount)}</span>
                  </div>
                )}

                {appliedGiftCard && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <CmsText slug="cart.giftCard" fallback="Gavekort" as="span" />
                    <span>-{formatPrice(appliedGiftCard.amount)}</span>
                  </div>
                )}

                <div className="flex justify-between text-secondary">
                  <CmsText slug="cart.shipping" fallback="Frakt" as="span" />
                  <span className="font-semibold text-onyx">
                    {shipping === null ? t('cart.shippingAtCheckout') : shipping === 0 ? (t('cart.free') || 'Gratis') : formatPrice(shipping)}
                  </span>
                </div>

                {isEstimated && Number.isFinite(estimatedTax) && (
                  <div className="flex justify-between text-[11px] text-secondary/80 pt-1">
                    <span>{t('cart.taxAmount')}</span>
                    <span>{formatPrice(estimatedTax)}</span>
                  </div>
                )}

                <div className="flex justify-between items-baseline pt-4 border-t border-outline-variant/30 text-base font-bold text-onyx">
                  <CmsText slug="cart.total" fallback="Totalt å betale" as="span" />
                  <span className="text-xl text-terracotta">{formatPrice(total)}</span>
                </div>
              </div>

              {/* Complete & Proceed to Payment Button */}
              <button
                type="button"
                onClick={handleSubmitOrder}
                disabled={isSubmitting}
                className={`w-full bg-terracotta text-white py-4 rounded-xl font-bold uppercase tracking-wider text-xs sm:text-sm hover:opacity-95 active:scale-95 transition-all shadow-md flex items-center justify-center gap-2.5 ${
                  isSubmitting ? 'opacity-75 cursor-not-allowed' : ''
                }`}
              >
                {isSubmitting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <CmsText slug="checkout.preparingPayment" fallback="Forbereder sikker betaling..." as="span" />
                  </>
                ) : (
                  <>
                    <Lock size={16} />
                    <span><CmsText slug="checkout.proceedButton" fallback="Fullfør og gå til betaling" as="span" /> ({formatPrice(total)})</span>
                  </>
                )}
              </button>

              {/* Supported Payment Logos */}
              <div className="space-y-3 pt-2 text-center">
                <CmsText
                  slug="checkout.wixPaymentsNotice"
                  fallback="Sikker betaling støttet via Wix Payments"
                  as="p"
                  className="text-[10px] text-secondary tracking-widest uppercase font-semibold"
                />
                <div className="flex justify-center items-center gap-2.5 pt-1 select-none">
                  <img
                    src="/vipps.svg"
                    alt="Vipps"
                    width={48}
                    height={32}
                    className="h-7 w-auto rounded border border-slate-200/70 shadow-xs hover:scale-105 transition-transform"
                  />
                  <img
                    src="/visa.svg"
                    alt="Visa"
                    width={48}
                    height={32}
                    className="h-7 w-auto rounded border border-slate-200/70 shadow-xs hover:scale-105 transition-transform"
                  />
                  <img
                    src="/mastercard.svg"
                    alt="Mastercard"
                    width={48}
                    height={32}
                    className="h-7 w-auto rounded border border-slate-200/70 shadow-xs hover:scale-105 transition-transform"
                  />
                  <img
                    src="/apple-pay.svg"
                    alt="Apple Pay"
                    width={48}
                    height={32}
                    className="h-7 w-auto rounded border border-slate-200/70 shadow-xs hover:scale-105 transition-transform"
                  />
                  <img
                    src="/google-pay.svg"
                    alt="Google Pay"
                    width={48}
                    height={32}
                    className="h-7 w-auto rounded border border-slate-200/70 shadow-xs hover:scale-105 transition-transform"
                  />
                </div>
              </div>

              {/* Trust assurances */}
              <div className="space-y-2.5 pt-4 border-t border-slate-100 text-[11px] text-secondary">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-terracotta shrink-0" />
                  <CmsText slug="checkout.guarantee1" fallback="14 dagers åpent kjøp og enkel retur" as="span" />
                </div>
                <div className="flex items-center gap-2.5">
                  <Truck size={16} className="text-terracotta shrink-0" />
                  <CmsText slug="checkout.guarantee2" fallback="Rask levering direkte til postkasse eller hentested" as="span" />
                </div>
              </div>
            </div>
          </aside>
        </div>
      </motion.main>

      {/* Loading Overlay while navigating to secure Wix cashier */}
      <AnimatePresence>
        {isSubmitting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white/95 backdrop-blur-md"
          >
            <div className="flex flex-col items-center space-y-6 max-w-sm px-6 text-center">
              <div className="relative w-16 h-16">
                <div className="w-16 h-16 border-4 border-slate-100 rounded-full"></div>
                <div className="absolute top-0 left-0 w-16 h-16 border-4 border-terracotta border-t-transparent rounded-full animate-spin"></div>
              </div>
              <div className="space-y-2 select-none">
                <h3 className="font-headline-md text-lg text-onyx font-bold">
                  {t('checkout.openingPayment')}
                </h3>
                <p className="text-xs text-secondary leading-relaxed">
                  {t('checkout.preparingPayment')}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
