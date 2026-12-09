import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import { useHydrated } from "@tanstack/react-router";
import i18n from "@/i18n";
import phrases from "./ui-ar.json";

/** For platform-owned copy only; never pass user messages or project descriptions. */
export function ui(text: string, values?: Record<string, string | number>, language = i18n.language): string {
  const key = text.replace(/\s+/g, " ").trim();
  const extraArabic: Record<string, string> = {
    "Job alerts": "تنبيهات الوظائف",
    "Manage alerts": "إدارة التنبيهات",
    "Manage the searches you want TRINE to watch for new jobs.": "أدر عمليات البحث التي تريد من ترين متابعتها للعثور على وظائف جديدة.",
    "No job alerts yet. Save a keyword or category from the jobs page.": "لا توجد تنبيهات بعد. احفظ كلمة مفتاحية أو فئة من صفحة الوظائف.",
    "Any keyword": "أي كلمة مفتاحية",
    "All categories": "كل الفئات",
    "Pause alert": "إيقاف التنبيه مؤقتاً",
    "Resume alert": "استئناف التنبيه",
    "Job alert updated.": "تم تحديث تنبيه الوظائف.",
    "A new job matches your alert": "وظيفة جديدة تطابق تنبيهك",
    "Save job alert": "حفظ تنبيه الوظائف",
    "Saving…": "جارٍ الحفظ…",
    "Job alert saved. We will notify you when a matching job is posted.": "تم حفظ تنبيه الوظائف. سنرسل إليك إشعاراً عند نشر وظيفة مطابقة.",
    "Get notified when new jobs match your keyword or category.": "احصل على إشعار عند نشر وظائف تطابق الكلمة المفتاحية أو الفئة.",
    "Gender": "الجنس",
    "Select gender": "اختر الجنس",
    "Male": "ذكر",
    "Female": "أنثى",
    "TRINE AI": "ترين للذكاء الاصطناعي",
    "TRINE AI control center": "مركز التحكم في ترين للذكاء الاصطناعي",
    "Manage availability, model, instructions, usage costs, and subscription allowances. API keys remain server-side secrets.": "تحكم في التوفر والنموذج والتعليمات وتكاليف الاستخدام وحدود الاشتراكات. تظل مفاتيح API محفوظة بأمان على الخادم.",
    "AI availability": "توفر الذكاء الاصطناعي",
    "Turn TRINE AI on or pause it for everyone.": "تشغيل ترين للذكاء الاصطناعي أو إيقافه مؤقتاً للجميع.",
    "Enabled": "مفعّل",
    "Paused": "متوقف مؤقتاً",
    "OpenAI model ID": "معرّف نموذج OpenAI",
    "Use a model ID available to your OpenAI API project.": "استخدم معرّف نموذج متاحاً لمشروع OpenAI API الخاص بك.",
    "Global AI instructions": "التعليمات العامة للذكاء الاصطناعي",
    "Add TRINE-specific tone, policies, and guidance...": "أضف أسلوب ترين وسياساته وإرشاداته...",
    "Maximum answer tokens": "الحد الأقصى لرموز الإجابة",
    "AI credit cost by activity": "تكلفة رصيد الذكاء الاصطناعي حسب النشاط",
    "Credits charged for each successful request. Values must be between 1 and 5.": "الأرصدة المخصومة لكل طلب ناجح. يجب أن تكون القيمة بين ١ و٥.",
    "Subscription plans": "خطط الاشتراك",
    "Edit monthly prices and credits. Prices are shown in USD; billing activation is a separate integration.": "عدّل الأسعار والأرصدة الشهرية. الأسعار بالدولار الأمريكي؛ وتفعيل الفوترة يحتاج إلى تكامل منفصل.",
    "Monthly price (USD)": "السعر الشهري (دولار أمريكي)",
    "Monthly credits": "الأرصدة الشهرية",
    "Available": "متاح",
    "Save TRINE AI settings": "حفظ إعدادات ترين للذكاء الاصطناعي",
    "Saving...": "جارٍ الحفظ...",
    "Loading TRINE AI controls...": "جارٍ تحميل أدوات التحكم في ترين للذكاء الاصطناعي...",
    "Could not load TRINE AI controls. Admin access and the database migration are required.": "تعذر تحميل أدوات التحكم. يلزم صلاحية الإدارة وتطبيق تحديث قاعدة البيانات.",
    "TRINE AI settings saved.": "تم حفظ إعدادات ترين للذكاء الاصطناعي.",
    "Could not save settings.": "تعذر حفظ الإعدادات.",
    "Could not save TRINE AI settings.": "تعذر حفظ إعدادات ترين للذكاء الاصطناعي.",
    "chat": "محادثة",
    "job": "مشروع",
    "proposal": "عرض",
    "profile": "ملف شخصي",
    "budget": "ميزانية",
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
