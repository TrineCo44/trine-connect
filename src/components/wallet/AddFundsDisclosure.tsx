import React, { useState, useEffect } from 'react';
import { useTranslation } from '@/i18n/use-translation';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { Plus, X, Wallet, Check, Loader2 } from 'lucide-react';

export interface AddFundsDisclosureProps {
  initialBalance: number;
  currency: string;
  presets: number[];
  onConfirm: (amount: number) => Promise<void>;
}

export const AddFundsDisclosure: React.FC<AddFundsDisclosureProps> = ({
  initialBalance,
  currency,
  presets,
  onConfirm,
}) => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedAmount, setSelectedAmount] = useState<number>(presets[1] ?? presets[0]);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [displayBalance, setDisplayBalance] = useState(initialBalance);

  useEffect(() => {
    if (!isProcessing && !isDone) {
      const timeout = setTimeout(() => setDisplayBalance(initialBalance), 0);
      return () => clearTimeout(timeout);
    }
  }, [initialBalance, isProcessing, isDone]);

  const handleClose = () => {
    setIsOpen(false);
    setIsProcessing(false);
    setIsDone(false);
    setError(null);
    setCustomAmount('');
  };

  const effectiveAmount = customAmount ? Number(customAmount) : selectedAmount;

  const handleConfirm = async () => {
    if (!effectiveAmount || effectiveAmount <= 0) {
      setError(t('wallet.enterPositiveAmount'));
      return;
    }
    setError(null);
    setIsProcessing(true);
    try {
      await onConfirm(effectiveAmount);
      setIsDone(true);
      setTimeout(handleClose, 1500);
    } catch (err: any) {
      setIsProcessing(false);
      setError(err?.message || t('wallet.paymentError'));
    }
  };

  const formatCurrency = (value: number) => {
    try {
      return new Intl.NumberFormat(i18n.language, { style: 'currency', currency }).format(value);
    } catch {
      return `${value} ${currency}`;
    }
  };

  return (
    <div className="flex min-h-full w-full flex-col items-center justify-center bg-transparent p-2 transition-colors duration-500 sm:p-4">
      <MotionConfig transition={{ type: 'spring', bounce: 0, duration: 0.6 }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {!isOpen ? (
            <motion.div
              key="collapsed"
              layoutId="add-funds-disclosure"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ opacity: { duration: 0.3 } }}
              style={{ borderRadius: 24 }}
              className="flex w-full max-w-sm items-center justify-between gap-4 overflow-hidden border border-[#ECECEC] bg-white p-3 dark:border-white/5 dark:bg-[#1C1C1E] sm:gap-10"
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <motion.div
                  layoutId="wallet-icon"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border-[1.5px] border-[#ECECEC] bg-linear-to-b from-[#F4F4F4] to-[#E2E3EA]/50 shadow-sm transition-colors sm:h-14 sm:w-14 dark:border-white/10 dark:from-[#2A2A2D] dark:to-[#1C1C1E]"
                >
                  <Wallet className="h-5 w-5 text-[#D1D0D7] sm:h-8 sm:w-8 dark:text-[#4A4A4D]" fill="currentColor" strokeWidth={1.5} />
                </motion.div>
                <div className="flex flex-col">
                  <motion.span layoutId="wallet-name" className="text-[10px] font-normal tracking-wider text-gray-400 capitalize sm:text-xs">
                    {t('wallet.title')}
                  </motion.span>
                  <motion.span layoutId="wallet-balance" className="font-sans text-base font-semibold text-[#010103] sm:text-xl dark:text-white">
                    {formatCurrency(displayBalance)}
                  </motion.span>
                </div>
              </div>
              <motion.button
                layoutId="add-funds-button"
                onClick={() => setIsOpen(true)}
                className="flex items-center gap-1 rounded-full bg-[#262629] px-3 py-2 text-xs font-semibold text-[#fefefe] transition-colors hover:bg-[#3d3d42] sm:px-4 sm:text-sm dark:bg-white dark:text-black dark:hover:bg-gray-200"
              >
                <Plus className="h-3 w-3 sm:h-4 sm:w-4" strokeWidth={3} />
                {t('wallet.addFunds')}
              </motion.button>
            </motion.div>
          ) : (
            <motion.div
              key="expanded"
              layoutId="add-funds-disclosure"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ opacity: { duration: 0.3 } }}
              className="flex w-full max-w-sm flex-col overflow-hidden border border-[#ECECEC] bg-white py-3 dark:border-white/5 dark:bg-[#1C1C1E]"
              style={{ borderRadius: 24 }}
            >
              <motion.div layout>
                <div className="flex items-center justify-between gap-2 px-4">
                  <div className="flex items-center gap-2">
                    <motion.div layoutId="wallet-icon" className="flex h-10 w-10 items-center justify-center rounded-xl border-[1.5px] border-[#ECECEC] bg-linear-to-b from-[#F4F4F4] to-[#E2E3EA]/50 shadow-sm sm:h-12 sm:w-12 dark:border-white/10 dark:from-[#2A2A2D] dark:to-[#1C1C1E]">
                      <Wallet className="h-5 w-5 text-[#D1D0D7] sm:h-7 sm:w-7 dark:text-[#4A4A4D]" fill="currentColor" strokeWidth={1.5} />
                    </motion.div>
                    <div className="flex flex-col">
                      <motion.span layoutId="wallet-name" className="text-[9px] font-medium text-[#9C9BA2] sm:text-[10px]">{t('wallet.title')}</motion.span>
                      <motion.span layoutId="wallet-balance" className="text-sm font-semibold text-[#010101] sm:text-base dark:text-white">{formatCurrency(displayBalance)}</motion.span>
                    </div>
                  </div>
                  <button title={t('wallet.close')} onClick={handleClose} className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F0EFF8] text-[#ACABB7] transition-colors hover:text-[#a09fab] sm:h-8 sm:w-8 dark:bg-white/10 dark:text-gray-400 dark:hover:text-white">
                    <X className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={3} />
                  </button>
                </div>
                <div className="mt-4 h-px w-full bg-[#ECECEC] dark:bg-white/5" />
                <div className="mt-5 flex flex-col gap-2 px-4">
                  <span className="text-xs font-medium text-[#848488] sm:text-sm">{t('wallet.paymobCheckout')}</span>
                </div>
                <div className="my-4 flex flex-col gap-2 px-4">
                  <span className="text-xs font-medium text-[#808083] sm:text-sm">{t('withdraw.amount')}</span>
                  <div className="flex gap-2">
                    {presets.map((amount) => {
                      const isSelected = !customAmount && selectedAmount === amount;
                      return (
                        <button key={amount} onClick={() => { setSelectedAmount(amount); setCustomAmount(''); }} className={`flex-1 rounded-lg border-[1.5px] py-2 text-[11px] font-semibold transition-all sm:text-sm ${isSelected ? 'border-[#000000] bg-[#fefefe] text-[#000000] ring-1 ring-[#000000] dark:border-white dark:bg-white dark:text-black' : 'border-[#ECECEC] bg-[#F6F5FA] text-[#000000] hover:border-[#dedbdb] dark:border-white/10 dark:bg-white/5 dark:text-gray-400 dark:hover:border-white/20'}`}>
                          {formatCurrency(amount)}
                        </button>
                      );
                    })}
                  </div>
                  <input type="number" min={1} placeholder={t('wallet.customAmount')} value={customAmount} onChange={(event) => setCustomAmount(event.target.value)} className="mt-1 rounded-lg border-[1.5px] border-[#ECECEC] bg-[#F6F5FA] px-3 py-2 text-sm text-black outline-none focus:border-black dark:border-white/10 dark:bg-white/5 dark:text-white dark:focus:border-white" />
                  {error && <span className="text-xs font-medium text-red-500">{error}</span>}
                </div>
                <div className="mt-1 px-4">
                  <motion.button layoutId="add-funds-button" onClick={handleConfirm} disabled={isProcessing || isDone} className="relative flex h-10 w-full items-center justify-start overflow-hidden rounded-full bg-neutral-900 px-6 font-semibold text-neutral-100 transition-colors sm:w-fit sm:min-w-35 dark:bg-white dark:text-black">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {isDone ? (
                        <motion.div key="done" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mx-auto flex items-center justify-center gap-2">
                          <div className="flex items-center justify-center rounded-full bg-white p-1 dark:bg-black"><Check className="size-3 text-[#262629] dark:text-white" strokeWidth={4} /></div>
                          <span className="text-sm">{t('wallet.redirecting')}</span>
                        </motion.div>
                      ) : isProcessing ? (
                        <motion.div key="processing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" /><span className="text-sm">{t('wallet.creatingCheckout')}</span>
                        </motion.div>
                      ) : (
                        <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2">
                          <Plus className="h-4 w-4" strokeWidth={3} /><span className="text-sm">{t('wallet.continueCheckout')}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    </div>
  );
};
