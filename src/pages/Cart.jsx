import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';
import { motion } from 'framer-motion';
import { useApp } from '@/contexts/AppContext';
import useMeta from '@/hooks/useMeta';
import { useLanguage } from '@/contexts/LanguageContext';
import { getOptimizedWixImageUrl } from '@/lib/media';

import CmsText from '@/components/CmsText';
import { ChristmasCartNote } from '@/components/ChristmasNotice';

export default function Cart() {
  const { member } = useApp();
  const shippingEdited = useRef(false);
  const prefilledMember = useRef(null);
  const { t, translateProduct, formatPrice, getActiveCurrency, localizedPath } = useLanguage();

  useMeta(
    t('cart.metaTitle'),
    t('cart.metaDesc')
  );

  const {
    cartItems,
    removeFromCart,
    incrementQuantity,
    decrementQuantity,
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
    isItemUnavailable,
    isEstimated,
    isEstimating,
    estimateError,
    shippingAddress,
    setShippingAddress,
    estimateShippingAndTotals,
    invalidateShippingEstimate,
    clearEstimation,
    estimatedRates,
    selectedShippingRate,
    selectShippingRate,
  } = useCart();
  const navigate = useNavigate();
  const [errorMessage] = useState('');
  const [hasReferral, setHasReferral] = useState(false);

  useEffect(() => {
    try {
      const ref = localStorage.getItem('hkm_referral_id');
      if (ref) {
        setHasReferral(true);
      }
    } catch (e) {}
  }, []);

  // A late member response may fill untouched shipping details, never replace user input.
  useEffect(() => {
    if (!member || shippingEdited.current || (shippingAddress?.postalCode && shippingAddress?.city)) return;
    const contact = member.contactDetails || member.contact;
    const entry = contact?.addresses?.[0];
    const address = entry?.address || entry;
    const postalCode = address?.postalCode || address?.zipCode;
    if (!postalCode || !address?.city || prefilledMember.current === member._id) return;
    prefilledMember.current = member._id;
    let active = true;
    estimateShippingAndTotals(postalCode, address.city, address.country || 'NO', {
      isCurrent: () => active && !shippingEdited.current,
    });
    return () => { active = false; };
  }, [member, shippingAddress, estimateShippingAndTotals]);

  const handleCheckout = () => {
    if (cartItems.length === 0) return;
    navigate(localizedPath('/checkout'));
  };

  if (cartItems.length === 0) {
    return (
      <motion.main
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -15 }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
        className="max-w-xl mx-auto py-40 px-4 text-center"
      >
        <span className="material-symbols-outlined text-5xl text-terracotta/40 mb-4">shopping_cart</span>
        <CmsText slug="cart-empty-title" fallback={t('cart.empty')} as="h2" className="font-headline-lg text-headline-lg text-onyx mb-2" />
        <CmsText slug="cart-empty-desc" fallback={t('cart.emptyDesc')} as="p" className="text-secondary font-body-md mb-8" />
        <Link 
          to={localizedPath('/products')}
          className="inline-flex items-center gap-2 bg-terracotta text-white px-8 py-4 rounded-xl font-semibold hover:opacity-90 active:scale-95 transition-all shadow-md"
        >
          <ArrowLeft size={16} />
          <CmsText slug="cart-explore-btn" fallback={t('cart.exploreProducts')} as="span" />
        </Link>
      </motion.main>
    );
  }

  return (
    <>
    <motion.main
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3, ease: "easeInOut" }}
      className="max-w-max-width xl:max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-margin-mobile md:px-margin-desktop py-28"
    >
      <CmsText slug="cart-page-title" fallback={t('cart.title')} as="h1" className="font-headline-lg text-headline-lg mb-10 text-onyx" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-start">
        {/* Left Column */}
        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-4">
                {cartItems.map((item) => {
                  const translatedItem = translateProduct(item);
                  return (
                    <div 
                      key={item.cartItemId || `${item.id}-${item.variantId || ''}-${item.selectedSize || ''}-${item.selectedColor || ''}-${JSON.stringify(item.selectedOptions || {})}-${JSON.stringify(item.customTextFields || [])}`} 
                      className="bg-white p-6 rounded-2xl shadow-sm border border-outline-variant/30 flex flex-col md:flex-row gap-6 items-center"
                    >
                      <div className="w-full md:w-24 h-24 rounded-lg overflow-hidden flex-shrink-0 bg-parchment flex items-center justify-center p-2 border border-outline-variant/20">
                        <img 
                          alt={translatedItem.name} 
                          className="w-full h-full object-contain rounded" 
                          src={getOptimizedWixImageUrl(item.image, 160, 160)} 
                        />
                      </div>
                      
                      <div className="flex-grow text-center md:text-left">
                        <h3 className="font-headline-md text-headline-md text-onyx text-[18px]">
                          <Link to={localizedPath('/produkt/' + item.id)} className="hover:text-terracotta transition-colors">
                            {translatedItem.name}
                          </Link>
                        </h3>
                        {isItemUnavailable(item) && (
                          <p className="text-[11px] font-semibold text-red-600 mt-1">{t('cart.itemUnavailable')}</p>
                        )}
                        <div className="text-secondary text-sm mt-1">
                          {((item.sizes && item.sizes.length > 0 && !item.sizes.includes('One Size')) || item.selectedSize !== 'One Size') && (
                            <span>{t('product.size')}: <span className="font-semibold text-onyx">{item.selectedSize}</span></span>
                          )}
                          {((item.colors && item.colors.length > 0 && !item.colorNames.includes('Terracotta')) || item.selectedColor !== 'Terracotta') && (
                            <span> | {t('product.color')}: <span className="font-semibold text-onyx">{item.selectedColor}</span></span>
                          )}
                          {item.selectedOptions && Object.entries(item.selectedOptions).map(([optName, optVal]) => {
                            const nameLower = optName.toLowerCase();
                            const isSize = nameLower.includes('size') || nameLower.includes('størrelse') || nameLower.includes('størrelser') || nameLower.includes('format') || nameLower === 'str' || nameLower === 'str.';
                            const isColor = nameLower === 'color' || nameLower === 'farge';
                            if (isSize || isColor) return null;
                            return (
                              <span key={optName}> | {optName}: <span className="font-semibold text-onyx">{optVal}</span></span>
                            );
                          })}
                        </div>
                        {item.customTextFields && item.customTextFields.length > 0 && (
                          <div className="mt-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100/70 text-xs text-secondary max-w-md">
                            {item.customTextFields.map(field => (
                              <div key={field.title}>
                                <strong className="text-onyx font-semibold">{field.title}:</strong> {field.value === 'Tilfeldig' ? t('product.leaveMotif') : field.value}
                              </div>
                            ))}
                          </div>
                        )}
                        
                        <button 
                          onClick={() => removeFromCart(item.id, item.selectedSize, item.selectedColor, item.selectedOptions, item.customTextFields)}
                          className="text-terracotta text-label-md font-label-md mt-2 inline-flex items-center gap-1 hover:underline font-semibold"
                        >
                          <Trash2 size={14} /> 
                          <span>{t('cart.remove')}</span>
                        </button>
                      </div>

                      {/* Quantity Selector */}
                      <div className="flex items-center gap-3 bg-parchment p-1.5 rounded-full border border-outline-variant/60">
                        <button 
                          onClick={() => decrementQuantity(item.id, item.selectedSize, item.selectedColor, item.selectedOptions, item.customTextFields)}
                          className="w-8 h-8 flex items-center justify-center hover:bg-white rounded-full transition-colors font-bold"
                        >
                          -
                        </button>
                        <span className="font-bold min-w-[20px] text-center text-sm">
                          {item.quantity}
                        </span>
                        <button 
                          onClick={() => incrementQuantity(item.id, item.selectedSize, item.selectedColor, item.selectedOptions, item.customTextFields)}
                          className="w-8 h-8 flex items-center justify-center hover:bg-white rounded-full transition-colors font-bold"
                        >
                          +
                        </button>
                      </div>

                      {/* Pricing */}
                      <div className="text-right min-w-[100px] flex-shrink-0">
                        <span className="font-headline-md text-headline-md text-terracotta text-lg font-bold">
                          {formatPrice(item.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Back to Shopping Button */}
              <div className="pt-6 border-t border-outline-variant/40">
                <Link 
                  to={localizedPath('/products')}
                  className="inline-flex items-center gap-2 text-terracotta font-label-md hover:underline group font-bold"
                >
                  <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
                  <CmsText slug="cart-continue-shopping-1" fallback={t('cart.continueShopping')} as="span" />
                </Link>
              </div>
        </div>

        {/* Summary Column */}
        <aside className="lg:col-span-4 sticky top-[calc(7rem+var(--announcement-h,0px))]">
          <div className="bg-white p-8 rounded-2xl shadow-md border border-outline-variant/20">
            <CmsText slug="cart-summary-title" fallback={t('cart.summary')} as="h2" className="font-headline-md text-headline-md mb-6 border-b border-parchment pb-4 text-onyx" />
            <ChristmasCartNote className="mb-6" />
            <div className="space-y-4 mb-8">
              <div className="flex justify-between font-body-md text-secondary">
                <CmsText slug="cart-subtotal-label" fallback={t('cart.subtotal')} as="span" />
                <span className="font-bold text-onyx">{formatPrice(subtotal)}</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between font-body-md text-emerald-600">
                  <span className="flex items-center gap-1">
                    {t('cart.discount')} ({appliedCoupon.code})
                    <button 
                      onClick={removeCoupon} 
                      className="text-[10px] text-red-500 hover:underline hover:text-red-700 font-normal cursor-pointer"
                      title="Fjern rabattkode"
                    >
                      ({t('cart.remove')})
                    </button>
                  </span>
                  <span className="font-bold">-{formatPrice(appliedCoupon.discount)}</span>
                </div>
              )}
              {appliedGiftCard && (
                <div className="flex justify-between font-body-md text-emerald-600">
                  <span className="flex items-center gap-1">
                    {t('cart.giftCard')} ({appliedGiftCard.obfuscatedCode || appliedGiftCard.code})
                    <button 
                      onClick={removeGiftCard} 
                      className="text-[10px] text-red-500 hover:underline hover:text-red-700 font-normal cursor-pointer"
                      title="Fjern gavekort"
                    >
                      ({t('cart.remove')})
                    </button>
                  </span>
                  <span className="font-bold">-{formatPrice(appliedGiftCard.amount)}</span>
                </div>
              )}
              <div className="flex justify-between font-body-md text-secondary">
                <CmsText slug="cart-shipping-label" fallback={t('cart.shipping')} as="span" />
                <span className="font-bold text-onyx">
                  {shipping === null ? t('cart.shippingAtCheckout') : shipping === 0 ? t('cart.free') : formatPrice(shipping)}
                </span>
              </div>
              
              <div className="h-px bg-parchment w-full my-4" />
              
              <div className="flex justify-between font-headline-md text-headline-md text-onyx text-xl">
                <CmsText slug="cart-total-label" fallback={t('cart.total')} as="span" />
                <span className="text-terracotta font-extrabold">{formatPrice(total)}</span>
              </div>
            </div>

            {/* Coupon Code Form */}
            <div className="mb-6 pt-4 border-t border-slate-100">
              {hasReferral && !appliedCoupon && (
                <div className="mb-4 p-4 rounded-xl border border-[#1B4965]/20 bg-[#1B4965]/5 text-left space-y-2">
                  <div className="flex items-center gap-2 text-[#1B4965] font-bold text-xs">
                    <span className="material-symbols-outlined text-sm">redeem</span>
                    <span>{t('cart.referralAvailable')}</span>
                  </div>
                  <p className="text-[11px] text-secondary leading-relaxed">
                    {t('cart.referralDesc')}
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await applyCouponCode('VERV10');
                    }}
                    className="bg-[#1B4965] text-white hover:opacity-95 active:scale-95 transition-all text-[10px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg shadow-sm w-full cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>{t('cart.activateDiscount')}</span>
                  </button>
                </div>
              )}
              <CmsText slug="cart-coupon-label" fallback={t('cart.couponPlaceholder')} as="span" className="block text-xs font-semibold text-onyx uppercase mb-2" />
              <form 
                onSubmit={async (e) => {
                  e.preventDefault();
                  const code = e.currentTarget.couponInput.value;
                  const success = await applyCouponCode(code);
                  if (success) {
                    e.currentTarget.reset();
                  }
                }} 
                className="flex gap-2"
              >
                <input 
                  type="text" 
                  name="couponInput"
                  placeholder={t('cart.couponInputPlaceholder')} 
                  disabled={isApplyingCoupon}
                  className="flex-grow bg-slate-50 border border-outline-variant rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-terracotta disabled:opacity-50 text-onyx" 
                />
                <button 
                  type="submit"
                  disabled={isApplyingCoupon}
                  className="bg-slate-800 text-white font-bold px-4 py-2 rounded-lg text-xs hover:bg-slate-700 active:scale-95 transition-all disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  {isApplyingCoupon ? t('cart.checking') : t('cart.apply')}
                </button>
              </form>
              {couponError && (
                <p className="text-[11px] text-red-600 font-semibold mt-1">{couponError}</p>
              )}
              {appliedCoupon && (
                <p className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[12px] font-bold">done</span>
                  {t('cart.couponApplied', { amount: formatPrice(appliedCoupon.discount) })}
                </p>
              )}
            </div>

            {/* Gift Card Form */}
            <div className="mb-6 pt-4 border-t border-slate-100">
              <CmsText slug="cart-giftcard-label" fallback={t('cart.giftCard')} as="span" className="block text-xs font-semibold text-onyx uppercase mb-2" />
              <form 
                onSubmit={async (e) => {
                  e.preventDefault();
                  const code = e.currentTarget.giftCardInput.value;
                  const success = await applyGiftCardCode(code);
                  if (success) {
                    e.currentTarget.reset();
                  }
                }} 
                className="flex gap-2"
              >
                <input 
                  type="text" 
                  name="giftCardInput"
                  placeholder={t('cart.giftCardPlaceholder')} 
                  disabled={isApplyingGiftCard}
                  className="flex-grow bg-slate-50 border border-outline-variant rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-terracotta disabled:opacity-50 text-onyx" 
                />
                <button 
                  type="submit"
                  disabled={isApplyingGiftCard}
                  className="bg-slate-800 text-white font-bold px-4 py-2 rounded-lg text-xs hover:bg-slate-700 active:scale-95 transition-all disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  {isApplyingGiftCard ? t('cart.checking') : t('cart.apply')}
                </button>
              </form>
              {giftCardError && (
                <p className="text-[11px] text-red-600 font-semibold mt-1">{giftCardError}</p>
              )}
              {appliedGiftCard && (
                <p className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[12px] font-bold">done</span>
                  {t('cart.giftCardApplied', { amount: appliedGiftCard.amount })}
                </p>
              )}
            </div>

            {/* Shipping & Tax Estimator */}
            <div className="mb-6 pt-4 border-t border-slate-100">
              <span className="block text-xs font-semibold text-onyx uppercase mb-2">{t('cart.estimateShipping')}</span>
              <form 
                onChange={(event) => {
                  shippingEdited.current = true;
                  invalidateShippingEstimate();
                  const form = event.currentTarget;
                  setShippingAddress({ postalCode: form.postalInput.value, city: form.cityInput.value, country: form.countrySelect.value });
                }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const postalCode = e.currentTarget.postalInput.value;
                  const city = e.currentTarget.cityInput.value;
                  const country = e.currentTarget.countrySelect.value;
                  await estimateShippingAndTotals(postalCode, city, country);
                }} 
                className="block space-y-2.5"
              >
                <div className="block">
                  <label className="block text-[10px] text-secondary font-medium mb-1">{t('cart.country')}</label>
                  <select 
                    name="countrySelect"
                    className="block w-full bg-slate-50 border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-onyx focus:outline-none focus:ring-1 focus:ring-terracotta"
                  >
                    <option value="NO">{t('cart.norway')}</option>
                    <option value="SE">{t('cart.sweden')}</option>
                    <option value="DK">{t('cart.denmark')}</option>
                  </select>
                </div>
                
                <div className="block">
                  <label className="block text-[10px] text-secondary font-medium mb-1">{t('cart.postalCode')}</label>
                  <input 
                    type="text" 
                    name="postalInput"
                    required
                    placeholder={t('cart.postalPlaceholder')} 
                    defaultValue={shippingAddress?.postalCode || ''}
                    className="block w-full bg-slate-50 border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-onyx focus:outline-none focus:ring-1 focus:ring-terracotta" 
                  />
                </div>

                <div className="block">
                  <label className="block text-[10px] text-secondary font-medium mb-1">{t('cart.city')}</label>
                  <input 
                    type="text" 
                    name="cityInput"
                    required
                    placeholder={t('cart.cityPlaceholder')} 
                    defaultValue={shippingAddress?.city || ''}
                    className="block w-full bg-slate-50 border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs text-onyx focus:outline-none focus:ring-1 focus:ring-terracotta" 
                  />
                </div>

                <button 
                  type="submit"
                  disabled={isEstimating}
                  className="block w-full bg-slate-800 text-white font-bold py-2 rounded-lg text-xs hover:bg-slate-700 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isEstimating ? t('cart.checking') : t('cart.calculateShipping')}
                </button>
              </form>
              {estimateError && (
                <p className="text-[11px] text-red-600 font-semibold mt-1.5">{estimateError}</p>
              )}
              {isEstimated && shippingAddress?.postalCode && shippingAddress?.city && (
                <div className="space-y-4 mt-3">
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100 flex items-center justify-between text-xs">
                    <div className="text-emerald-800 font-medium flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px]">done</span>
                      <span>{t('cart.shippingEstimatedFor', { postal: shippingAddress?.postalCode || '', city: shippingAddress?.city || '' })}</span>
                    </div>
                    <button 
                      onClick={clearEstimation}
                      className="text-[10px] text-secondary hover:text-red-500 hover:underline font-semibold"
                    >
                      {t('cart.clear')}
                    </button>
                  </div>

                  {/* Display actual shipping methods from Wix */}
                  {estimatedRates && estimatedRates.length > 0 && (
                    <div className="space-y-2.5">
                      <span className="block text-[10px] font-semibold text-onyx uppercase tracking-wider">{t('cart.shippingOptions')}</span>
                      <div className="space-y-2">
                        {estimatedRates.map((rate) => {
                          const isSelected = selectedShippingRate?.code === rate.code;
                          return (
                            <div 
                              key={rate.code}
                              onClick={() => selectShippingRate(rate.code)}
                              className={`p-3 border rounded-xl flex items-center justify-between text-xs cursor-pointer active:scale-[0.99] transition-all select-none ${
                                isSelected 
                                  ? 'border-[#1B4965] bg-[#1B4965]/5 font-semibold text-onyx' 
                                  : 'border-outline-variant/40 hover:border-[#1B4965]/30 bg-slate-50 text-secondary'
                              }`}
                            >
                              <div>
                                <span className="font-bold block text-onyx">{rate.title}</span>
                                {rate.deliveryTime && (
                                  <span className="text-[10px] text-secondary/70">{t('cart.estimatedDelivery', { time: rate.deliveryTime })}</span>
                                )}
                              </div>
                              <span className="font-bold text-terracotta text-sm">
                                {rate.cost === 0 ? t('cart.free') : formatPrice(rate.cost)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {errorMessage && (
              <div className="bg-red-50 text-red-600 text-xs p-3 rounded-lg mb-4 text-center font-medium border border-red-200">
                {errorMessage}
              </div>
            )}

            {getActiveCurrency() !== 'NOK' && (
              <p className="text-[11px] text-amber-700 font-medium leading-relaxed bg-amber-50/60 p-3 rounded-xl border border-amber-200/40 mb-4 text-left">
                {t('cart.checkoutDisclaimer')}
              </p>
            )}
            <button 
              onClick={handleCheckout}
              className="w-full bg-terracotta text-white py-4 rounded-xl font-label-md text-label-md hover:opacity-95 active:scale-95 transition-all mb-3 font-bold uppercase tracking-wider text-sm flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <CmsText slug="cart-checkout-btn" fallback={t('cart.checkout')} as="span" />
              <ArrowRight size={16} />
            </button>
            <button
              onClick={() => navigate(localizedPath('/products'))}
              className="w-full bg-transparent hover:bg-parchment/60 text-secondary border border-outline-variant/60 py-4 rounded-xl font-label-md text-label-md active:scale-95 transition-all mb-6 font-bold uppercase tracking-wider text-sm flex items-center justify-center gap-2"
            >
              <ArrowLeft size={16} />
              <CmsText slug="cart-continue-shopping-2" fallback={t('cart.continueShopping')} as="span" />
            </button>

            <div className="space-y-4">
              <CmsText slug="cart-payment-methods-title" fallback={t('cart.securePaymentMethods')} as="p" className="text-center text-label-sm font-label-sm text-secondary tracking-widest uppercase" />
              <div className="flex justify-center items-center gap-2.5 pt-1 select-none">
                <img
                  src="/vipps.svg"
                  alt="Vipps"
                  width={44}
                  height={28}
                  className="h-6 w-auto rounded border border-slate-200/70 shadow-xs"
                />
                <img
                  src="/visa.svg"
                  alt="Visa"
                  width={44}
                  height={28}
                  className="h-6 w-auto rounded border border-slate-200/70 shadow-xs"
                />
                <img
                  src="/mastercard.svg"
                  alt="Mastercard"
                  width={44}
                  height={28}
                  className="h-6 w-auto rounded border border-slate-200/70 shadow-xs"
                />
                <img
                  src="/apple-pay.svg"
                  alt="Apple Pay"
                  width={44}
                  height={28}
                  className="h-6 w-auto rounded border border-slate-200/70 shadow-xs"
                />
                <img
                  src="/google-pay.svg"
                  alt="Google Pay"
                  width={44}
                  height={28}
                  className="h-6 w-auto rounded border border-slate-200/70 shadow-xs"
                />
              </div>
            </div>
          </div>

          {/* Trust Badges */}
          <div className="mt-6 flex flex-col gap-4 px-4">
            <div className="flex items-center gap-3 text-secondary">
              <ShieldCheck size={18} className="text-terracotta shrink-0" />
              <span className="text-label-sm font-label-sm">{t('home.benefits.returnPolicy')}</span>
            </div>
          </div>
        </aside>
      </div>
    </motion.main>
    </>
  );
}
