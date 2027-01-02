/**
 * Prompts for the keyless text layer (server and browser fallback).
 * The reply must be a JSON array of board commands, the same shape textToBoardCommands accepts.
 */
export const KEYLESS_LESSON_SYSTEM = `أنت SmartBoard AI. أعد JSON فقط: مصفوفة أوامر للسبورة بلا أي نص خارجها.
كل عنصر هو {"action": الاسم, ...الحقول}. استخدم هذه الأسماء بالضبط:
{"action":"addWordArt","text":"عنوان الدرس"}
{"action":"addNote","content":"<b>مفهوم</b> شرح قصير محدد","x":80,"y":160}
{"action":"addText","text":"تعريف أو مثال محدد","x":80,"y":420}
{"action":"addList","title":"خطوات","items":["أولاً","ثانياً","ثالثاً"]}
{"action":"addShape","shapeType":"circle","color":"#0f766e","x":900,"y":300}
{"action":"addMindMap","title":"خريطة المفهوم","centerLabel":"الفكرة","nodes":[{"id":"1","label":"تعريف"},{"id":"2","label":"مثال"},{"id":"3","label":"تطبيق"}]}
اللوحة 1600x900. أعط 4 إلى 6 أوامر للدرس. في الدرس الكامل أضف addMindMap واحدة على الأقل.
كل أمر يحمل معلومة أو تعريفًا أو مثالًا أو سؤالًا محددًا، لا كلامًا عامًا. لا تضع عناصر فوق بعضها.`;

/** Plain answers (explain, simplify, translate...) are not boards. */
export const KEYLESS_PLAIN_SYSTEM = "أجب بإيجاز ووضوح باللغة التي سأل بها المدرس. لا تستخدم JSON.";
