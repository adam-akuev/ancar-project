package com.lms.service.ai;

import java.util.regex.Pattern;

/**
 * Защита от «слива» решения: ответ ИИ не показывается ученику, если в нём есть код.
 * Чистая функция (тест рядом). Псевдокод уровня 3 пишется русскими словами и проходит проверку,
 * а настоящий код на Python / JavaScript / Java — нет.
 */
public final class HintGuard {
    private HintGuard() {}

    /** Строка, похожая на оператор языка программирования, а не на фразу */
    private static final Pattern CODE_LINE = Pattern.compile(
            "^\\s*(?:"
                    + "(?:def|class|import|from|return|elif|else|while|for|if|try|except|lambda)\\b.*[:)]\\s*$"   // Python
                    + "|(?:function|const|let|var|return|for|while|if)\\b.*[;{)]\\s*$"                            // JavaScript
                    + "|(?:public|private|protected|static|int|long|boolean|String|double|char|void)\\b.*[;{)]\\s*$" // Java
                    + "|.*[;{}]\\s*$"                                                                           // строка оканчивается на ; { }
                    + "|.*=>.*"                                                                                 // стрелочная функция
                    + ")");

    /** Объявление функции с именем из задачи — это уже начало готового решения */
    private static Pattern definitionOf(String functionName) {
        String fn = Pattern.quote(functionName == null || functionName.isBlank() ? "solution" : functionName);
        return Pattern.compile("(?:def|function|\\w+\\s+(?:static\\s+)?\\w+(?:\\[])?)\\s+" + fn + "\\s*\\(|(?:const|let|var)\\s+" + fn + "\\s*=");
    }

    /** true — ответ содержит код, показывать нельзя */
    public static boolean leaksCode(String text, String functionName) {
        if (text == null) return false;
        if (text.contains("```") || text.contains("<code>")) return true;
        if (definitionOf(functionName).matcher(text).find()) return true;
        int codeLines = 0;
        for (String line : text.split("\\R")) {
            if (CODE_LINE.matcher(line).matches()) codeLines++;
        }
        return codeLines >= 2;
    }

    /** Убирает markdown-разметку, которую интерфейс не рендерит, и лишние пустые строки */
    public static String tidy(String text) {
        return text.replaceAll("\\*\\*(.+?)\\*\\*", "$1")
                .replaceAll("(?m)^#+\\s*", "")
                .replaceAll("\\n{3,}", "\n\n")
                .strip();
    }
}
