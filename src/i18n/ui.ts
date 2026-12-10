import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import { useHydrated } from "@tanstack/react-router";
import i18n from "@/i18n";
import phrases from "./ui-ar.json";

/** For platform-owned copy only; never pass user messages or project descriptions. */
export function ui(text: string, values?: Record<string, string | number>, language = i18n.language): string {
  const key = text.replace(/\s+/g, " ").trim();
  const extraArabic: Record<string, string> = {
    "Edit proposal": "تعديل العرض",
    "Cancel edit": "إلغاء التعديل",
    "Cover letter": "رسالة التقديم",
    "Your bid": "قيمة عرضك",
    "Delivery time (days)": "مدة التسليم (بالأيام)",
    "Save changes": "حفظ التغييرات",
    "Proposal updated successfully.": "تم تحديث العرض بنجاح.",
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
    "9. TRINE Pay and payment information": "٩. ترين باي ومعلومات المدفوعات",
    "TRINE Pay is the payment-orchestration and transaction-record layer within the marketplace. TRINE may record payment requests, provider references, transaction statuses, wallet accounting entries, payout requests, fees, refunds and dispute adjustments so users can view an auditable payment history. These internal records are bookkeeping records; a wallet balance or ledger entry is not a bank deposit, stored-value account, or proof that funds are held in a segregated account.": "ترين باي هي طبقة تنسيق المدفوعات وسجلات المعاملات داخل المنصة. قد تسجل ترين طلبات الدفع ومراجع مزودي الخدمة وحالات المعاملات وقيود المحفظة وطلبات السحب والرسوم والمبالغ المستردة والتسويات المتعلقة بالنزاعات، حتى يتمكن المستخدمون من الاطلاع على سجل مدفوعات قابل للمراجعة. هذه السجلات داخلية ومحاسبية؛ ولا يُعد رصيد المحفظة أو قيد دفتر الحسابات وديعة مصرفية أو حساب أموال مخزنة أو دليلاً على حفظ الأموال في حساب منفصل.",
    "Where a payment method is enabled, the actual card processing, custody, settlement, escrow holding or payout is performed by the relevant third-party payment provider or other appropriately licensed financial institution under its own terms and privacy notice. TRINE does not itself issue cards, accept deposits as a bank, or provide regulated e-money services. Payment methods and countries may be unavailable until provider onboarding, legal review and operational approval are complete.": "عند تفعيل وسيلة دفع، يتولى مزود الدفع الخارجي المعني أو مؤسسة مالية مرخصة حسب الأصول معالجة البطاقات أو حفظ الأموال أو التسوية أو الاحتفاظ بأموال الضمان أو تنفيذ التحويلات، وذلك وفق شروطه وإشعار الخصوصية الخاص به. لا تصدر ترين بطاقات بنفسها، ولا تقبل الودائع بصفتها بنكاً، ولا تقدم خدمات نقود إلكترونية خاضعة للتنظيم. وقد لا تتوفر بعض وسائل الدفع أو البلدان حتى اكتمال اعتماد المزود والمراجعة القانونية والموافقة التشغيلية.",
    "To initiate and reconcile a payment, TRINE may share the minimum necessary information with the selected provider, including your name, contact details, identity-verification status, transaction amount and currency, payment reference, and payout destination. Providers may independently collect additional information and use it for identity checks, sanctions screening, fraud prevention, payment processing, dispute handling and legal compliance.": "لبدء الدفع ومطابقته، قد تشارك ترين الحد الأدنى الضروري من المعلومات مع مزود الخدمة المختار، بما في ذلك اسمك وبيانات الاتصال وحالة التحقق من الهوية ومبلغ المعاملة وعملتها ومرجع الدفع ووجهة استلام الأموال. وقد يجمع المزودون معلومات إضافية بشكل مستقل ويستخدمونها للتحقق من الهوية وفحص قوائم العقوبات ومنع الاحتيال ومعالجة المدفوعات والنزاعات والامتثال للقانون.",
    "TRINE receives and stores payment status messages, provider transaction identifiers, limited event details, and records needed to reconcile payments and investigate errors, chargebacks or suspected fraud. A browser redirect or screenshot alone is not treated as confirmation that a payment succeeded; payment status must be confirmed through the provider's authenticated server-to-server process.": "تستقبل ترين وتحفظ رسائل حالة الدفع ومعرّفات المعاملات لدى المزود وبعض تفاصيل الأحداث والسجلات اللازمة لمطابقة المدفوعات والتحقيق في الأخطاء أو الاعتراضات على المدفوعات أو الاشتباه في الاحتيال. ولا يُعد الرجوع عبر المتصفح أو تقديم لقطة شاشة وحدهما تأكيداً لنجاح الدفع؛ بل يجب تأكيد الحالة من خلال عملية موثّقة وآمنة بين خوادم المزود وترين.",
    "Payment and ledger records are access-controlled and retained for accounting, fraud prevention, customer support, dispute resolution and legal compliance. We do not store full card numbers or card security codes in TRINE's application database. Card details, when supported, must be entered through the provider's secure checkout or tokenization flow.": "تخضع سجلات المدفوعات ودفتر الحسابات لضوابط الوصول، ويتم الاحتفاظ بها لأغراض المحاسبة ومنع الاحتيال ودعم العملاء وحل النزاعات والامتثال القانوني. لا نخزن أرقام البطاقات كاملة أو رموز أمانها في قاعدة بيانات تطبيق ترين. وعند دعم الدفع بالبطاقة، يجب إدخال بياناتها عبر صفحة الدفع الآمنة أو آلية الترميز التابعة لمزود الخدمة.",
    "10. TRINE Pay, payment providers and transaction records": "١٠. ترين باي ومزودو الدفع وسجلات المعاملات",
    "Clients pay a 5% platform fee when funding milestones, direct service-package orders, and design-contest prizes. Freelancers pay 0% platform commission on milestone releases and contest prize payouts. Any withdrawal processing fee is separate, disclosed before a withdrawal is confirmed, and may apply according to the current fee schedule.": "يدفع العملاء رسماً للمنصة بنسبة 5% عند تمويل المراحل وطلبات الخدمات المباشرة وجوائز مسابقات التصميم. ولا يدفع المستقلون عمولة للمنصة عند تحرير مستحقات المراحل أو استلام جوائز المسابقات. وتُعد رسوم معالجة السحب منفصلة، ويتم توضيحها قبل تأكيد طلب السحب، وقد تُطبق وفقاً لجدول الرسوم الحالي.",
    "TRINE Pay operations": "عمليات ترين باي",
    "Read-only payment, provider, webhook and ledger monitoring.": "مراقبة للمدفوعات ومزودي الخدمة وإشعارات الويب ودفتر الحسابات للعرض فقط.",
    "Provider registry controls new routing only; existing Paymob checkout keeps its current configuration.": "يتحكم سجل مزودي الخدمة في مسارات الدفع الجديدة فقط؛ وتظل إعدادات الدفع الحالية عبر باي موب كما هي.",
    "Complete your first name, last name and a valid phone number in your TRINE profile before starting a payment.": "أكمل الاسم الأول واسم العائلة ورقم هاتف صالحاً في ملفك الشخصي على ترين قبل بدء الدفع.",
    "You already have a pending top-up. Complete it or contact support before starting another.": "لديك عملية شحن معلّقة بالفعل. أكملها أو تواصل مع الدعم قبل بدء عملية أخرى.",
    "No secrets or raw webhook payloads are shown here.": "لا تُعرض المفاتيح السرية أو بيانات إشعارات الويب الخام هنا.",
    "TRINE Pay migrations must be applied before this dashboard is available.": "يجب تطبيق ترحيلات قاعدة بيانات ترين باي قبل إتاحة لوحة المعلومات هذه.",
    "Payment providers": "مزودو الدفع",
    "Payment intents": "طلبات الدفع",
    "Webhook events": "أحداث إشعارات الويب",
    "Ledger journals": "قيود دفتر الحسابات",
    "No providers registered yet.": "لم يتم تسجيل مزودي دفع بعد.",
    "No payment intents yet.": "لا توجد طلبات دفع بعد.",
    "No webhook events yet.": "لا توجد أحداث إشعارات ويب بعد.",
    "No ledger journals yet.": "لا توجد قيود دفتر حسابات بعد.",
    "Disabled": "معطّل",
    "Live approved": "معتمد للتشغيل الفعلي",
    "Sandbox / not approved": "بيئة اختبار / غير معتمد",
    "Signature verified": "تم التحقق من التوقيع",
    "Signature not verified": "لم يتم التحقق من التوقيع",
    "Posted": "مُرحّل",
    "Draft": "مسودة",
    "Provider activation remains disabled until onboarding and legal approval are complete.": "سيظل تفعيل مزودي الدفع معطلاً حتى اكتمال إجراءات الاعتماد والموافقة القانونية.",
    "card_acquirer": "معالج بطاقات",
    "bank_transfer": "تحويل بنكي",
    "mobile_money": "أموال عبر الهاتف",
    "wallet": "محفظة",
    "escrow": "ضمان",
    "payout": "سحب",
    "sandbox": "بيئة اختبار",
    "live": "تشغيل فعلي",
    "received": "مستلم",
    "processing": "قيد المعالجة",
    "processed": "تمت المعالجة",
    "ignored": "تم التجاهل",
    "failed": "فشل",
    "created": "تم الإنشاء",
    "requires_action": "يتطلب إجراء",
    "succeeded": "ناجح",
    "cancelled": "ملغى",
    "expired": "منتهي",
    "refunded": "مسترد",
    "TRINE Pay provides payment orchestration, payment-status tracking and internal transaction accounting within TRINE. Its wallet and ledger screens are records of amounts attributed to your account; they are not bank accounts, deposits, stored-value accounts, or a guarantee that funds are held in a segregated account.": "توفر ترين باي تنسيق عمليات الدفع وتتبع حالاتها والمحاسبة الداخلية للمعاملات داخل ترين. وتعرض صفحات المحفظة ودفتر الحسابات سجلات للمبالغ المنسوبة إلى حسابك؛ لكنها ليست حسابات مصرفية أو ودائع أو حسابات أموال مخزنة، ولا تضمن أن الأموال محفوظة في حساب منفصل.",
    "Where available, card acquiring, payment collection, custody, escrow holding, settlement, refunds and payouts are carried out by the third-party payment provider or appropriately licensed financial institution identified during checkout or payout. That provider's own terms, fees, eligibility rules and privacy notice also apply. TRINE does not itself operate as a bank, card issuer or e-money institution.": "عند توفر الخدمة، يتولى مزود الدفع الخارجي أو المؤسسة المالية المرخصة والمحددة أثناء الدفع أو السحب عمليات قبول البطاقات وتحصيل المدفوعات وحفظ الأموال والضمان والتسوية والاسترداد والتحويلات. كما تسري شروط المزود ورسومه وقواعد الأهلية وإشعار الخصوصية الخاص به. ولا تعمل ترين بنفسها كبنك أو جهة إصدار بطاقات أو مؤسسة نقود إلكترونية.",
    "Payment methods are offered only where the relevant provider has been onboarded and approved for the applicable country, currency and transaction type. A method may be paused, limited or removed for legal, security, technical or provider reasons. TRINE may request identity or business verification before enabling payment features or processing withdrawals.": "لا تُتاح وسائل الدفع إلا بعد اعتماد مزود الخدمة للبلد والعملة ونوع المعاملة المعني. وقد يتم إيقاف وسيلة أو تقييدها أو إزالتها لأسباب قانونية أو أمنية أو تقنية أو بناءً على متطلبات المزود. وقد تطلب ترين التحقق من الهوية أو النشاط التجاري قبل تفعيل ميزات الدفع أو معالجة عمليات السحب.",
    "You authorize TRINE to send the transaction details needed to the selected provider and to receive status, reference and reconciliation information. A payment is not considered successful solely because a browser returns to TRINE, a user uploads a receipt, or a checkout page displays a message. TRINE relies on authenticated provider notifications and server-side verification before updating a payment as completed.": "تفوض ترين بإرسال تفاصيل المعاملة اللازمة إلى مزود الخدمة المختار واستقبال معلومات الحالة والمرجع والمطابقة. ولا يُعتبر الدفع ناجحاً لمجرد عودة المتصفح إلى ترين أو رفع المستخدم لإيصال أو ظهور رسالة في صفحة الدفع. وتعتمد ترين على إشعارات موثقة من المزود والتحقق من جهة الخادم قبل تحديث حالة الدفع إلى مكتمل.",
    "Each payment request may have an idempotency reference to prevent duplicate processing. Do not repeatedly create new payment requests when a transaction is pending; check the transaction history or contact support. If a provider reports a duplicate, reversal, chargeback or failed settlement, TRINE may correct the internal accounting record, pause a related withdrawal, request evidence, or reverse an unsettled credit as permitted by law and the provider's rules.": "قد يتضمن كل طلب دفع مرجعاً لمنع تكرار المعالجة. لا تنشئ طلبات دفع جديدة بشكل متكرر عندما تكون المعاملة قيد الانتظار؛ بل راجع سجل المعاملات أو تواصل مع الدعم. وإذا أبلغ المزود عن معاملة مكررة أو معكوسة أو اعتراض على الدفع أو فشل التسوية، فقد تصحح ترين السجل المحاسبي الداخلي أو توقف عملية سحب مرتبطة أو تطلب مستندات أو تعكس رصيداً لم تتم تسويته، وفقاً للقانون وقواعد المزود.",
    "Any processing, conversion, withdrawal or provider fee will be shown before you confirm the relevant transaction where the provider supplies that information. Exchange rates, settlement timing, minimums, limits and availability may be set by the provider and can change. The current withdrawal limits and 5% TRINE processing fee stated in these Terms continue to apply unless the checkout or an updated fee schedule expressly says otherwise.": "سيتم عرض أي رسوم للمعالجة أو تحويل العملة أو السحب أو مزود الخدمة قبل تأكيد المعاملة متى وفر المزود هذه المعلومات. وقد يحدد المزود أسعار الصرف ومواعيد التسوية والحدود الدنيا والقصوى ومدى التوفر، ويمكن أن تتغير. وتظل حدود السحب الحالية ورسوم معالجة ترين البالغة ٥٪ والمنصوص عليها في هذه الشروط سارية ما لم تنص صفحة الدفع أو قائمة رسوم محدثة صراحةً على خلاف ذلك.",
    "TRINE's internal ledger is designed to keep balanced, traceable accounting records. It does not independently move money, guarantee provider solvency, insure balances, or replace the provider's official transaction record. If a wallet display and a provider statement conflict, TRINE may temporarily restrict the affected amount while the records are reconciled.": "صُمم دفتر الحسابات الداخلي لترين للاحتفاظ بسجلات محاسبية متوازنة وقابلة للتتبع. لكنه لا ينقل الأموال بشكل مستقل، ولا يضمن ملاءة مزود الخدمة، ولا يؤمّن الأرصدة، ولا يحل محل سجل المعاملة الرسمي لدى المزود. وإذا تعارض رصيد المحفظة المعروض مع كشف المزود، فقد تقيد ترين المبلغ المعني مؤقتاً إلى حين مطابقة السجلات.",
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
