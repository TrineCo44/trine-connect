import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import { useHydrated } from "@tanstack/react-router";
import i18n from "@/i18n";
import phrases from "./ui-ar.json";

/** For platform-owned copy only; never pass user messages or project descriptions. */
export function ui(text: string, values?: Record<string, string | number>, language = i18n.language): string {
  const key = text.replace(/\s+/g, " ").trim();
  const extraArabic: Record<string, string> = {
    "TRINE AI": "ترين للذكاء الاصطناعي",
    "Free": "مجاني",
    "Starter": "المبتدئ",
    "Pro": "احترافي",
    "Business": "الأعمال",
    "Monthly AI allowance": "رصيد الذكاء الاصطناعي الشهري",
    "{{remaining}} AI credits left this month": "متبقي {{remaining}} رصيد ذكاء اصطناعي هذا الشهر",
    "Your freelance assistant, built into TRINE.": "مساعدك للعمل الحر، مدمج داخل ترين.",
    "Work smarter": "اعمل بذكاء أكبر",
    "Ask anything": "اسأل عن أي شيء",
    "Create a job": "أنشئ مشروعاً",
    "Write a proposal": "اكتب عرضاً",
    "Improve my profile": "حسّن ملفي الشخصي",
    "Estimate a project": "قدّر تكلفة مشروع",
    "Choose a tool, describe what you need, and TRINE AI will prepare a draft or practical guidance.": "اختر أداة واشرح ما تحتاجه، وسيُعدّ لك ترين للذكاء الاصطناعي مسودة أو إرشادات عملية.",
    "What can we help you build today?": "ما الذي يمكننا مساعدتك في إنجازه اليوم؟",
    "Start with a short description. You can review and edit every result before using it.": "ابدأ بوصف قصير. يمكنك مراجعة كل نتيجة وتعديلها قبل استخدامها.",
    "TRINE AI is thinking...": "ترين للذكاء الاصطناعي يفكر...",
    "AI can make mistakes. Review drafts before using them.": "قد يخطئ الذكاء الاصطناعي. راجع المسودات قبل استخدامها.",
    "Your messages are not saved in TRINE chat history.": "لا تُحفظ رسائلك في سجل محادثات ترين.",
    "New chat": "محادثة جديدة",
    "Copy": "نسخ",
    "Copied to clipboard": "تم النسخ",
    "Could not copy the answer": "تعذر نسخ الإجابة",
    "Send message": "إرسال الرسالة",
    "TRINE AI couldn't complete that request. Please try again.": "لم يتمكن ترين للذكاء الاصطناعي من إكمال الطلب. حاول مرة أخرى.",
    "Ask TRINE AI anything about freelancing...": "اسأل ترين للذكاء الاصطناعي عن العمل الحر...",
    "Describe the person you need, the work, and the result you expect...": "صف الشخص الذي تحتاجه والعمل والنتيجة المتوقعة...",
    "Paste the job description and share your real skills and relevant experience...": "الصق وصف المشروع وشارك مهاراتك وخبراتك الفعلية ذات الصلة...",
    "Paste your current profile or service description and tell me what you want to improve...": "الصق وصف ملفك الشخصي أو خدمتك وأخبرني بما تريد تحسينه...",
    "Describe the project, deliverables, complexity, and deadline...": "صف المشروع والمخرجات المطلوبة ومدى تعقيده والموعد النهائي...",
  };
  const translated = language?.startsWith("ar")
    ? (phrases as Record<string, string>)[key] ?? extraArabic[key] ?? text
    : text.replace(/&amp;/g, "&");
  return translated.replace(/\{\{(\w+)\}\}/g, (match, name: string) => {
    const value = values?.[name];
    if (value === undefined || value === null) return match;
    return language?.startsWith("ar") && typeof value === "number"
      ? new Intl.NumberFormat("ar").format(value)
      : String(value);
  });
}

/** Subscribe each consuming component to language changes, including memoized views. */
export function useUi() {
  const { i18n: instance } = useTranslation();
  const hydrated = useHydrated();
  const language = hydrated ? instance.language : "en";
  return useCallback((text: string, values?: Record<string, string | number>) => {
    return ui(text, values, language);
  }, [language]);
}
