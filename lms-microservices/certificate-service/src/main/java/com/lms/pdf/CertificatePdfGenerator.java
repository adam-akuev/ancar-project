package com.lms.pdf;

import com.lms.model.Certificate;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDDocumentInformation;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.state.PDExtendedGraphicsState;
import org.apache.pdfbox.pdmodel.graphics.state.RenderingMode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Сертификат в фирменном стиле «Курсора» (те же цвета, что токены lms-web/src/styles.css):
 * альбомный A4, слева тёмная панель с логотипом и печатью-результатом, справа имя, курс и реквизиты.
 * Рисуется примитивами PDFBox — без картинок и внешних шаблонов. Вид продублирован в вебе (CertificateView.tsx).
 */
@Component
public class CertificatePdfGenerator {

    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.forLanguageTag("ru"));

    private static final Color PAPER = new Color(0xF3, 0xF2, 0xEC);
    private static final Color INK = new Color(0x12, 0x11, 0x17);
    private static final Color MUTED = new Color(0x5D, 0x5C, 0x66);
    private static final Color LINE = new Color(0xDC, 0xDA, 0xD1);
    private static final Color ACCENT = new Color(0x3B, 0x37, 0xE6);
    private static final Color LIME = new Color(0xD7, 0xF2, 0x4A);
    private static final Color WHITE = Color.WHITE;

    private static final float[][] CURSOR = {{10, 7.5f}, {23.5f, 17.2f}, {17.5f, 18.1f}, {20.9f, 24.7f}, {18f, 26.2f}, {14.6f, 19.6f}, {10, 23.7f}};

    private final String verifyBaseUrl;

    public CertificatePdfGenerator(@Value("${app.frontend-url:http://localhost}") String frontendUrl) {
        this.verifyBaseUrl = frontendUrl.replaceAll("/+$", "") + "/verify/";
    }

    public byte[] generate(Certificate certificate) {
        try (PDDocument document = new PDDocument()) {
            PDPage page = new PDPage(new PDRectangle(PDRectangle.A4.getHeight(), PDRectangle.A4.getWidth()));
            document.addPage(page);
            PDDocumentInformation info = document.getDocumentInformation();
            info.setTitle("Сертификат " + certificate.getCertificateNumber());
            info.setAuthor("Курсор — тренажёр программирования");

            PDFont font = PDType0Font.load(document, new ClassPathResource("fonts/DejaVuSans.ttf").getInputStream());
            float w = page.getMediaBox().getWidth();
            float h = page.getMediaBox().getHeight();

            try (PDPageContentStream cs = new PDPageContentStream(document, page)) {
                drawBackground(cs, w, h);
                drawLeftPanel(cs, font, certificate, h);
                drawBody(cs, font, certificate, w, h);
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            document.save(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException("Не удалось сгенерировать PDF сертификата", e);
        }
    }

    private void drawBackground(PDPageContentStream cs, float w, float h) throws IOException {
        cs.setNonStrokingColor(PAPER);
        cs.addRect(0, 0, w, h);
        cs.fill();
        // Тонкая рамка
        cs.setStrokingColor(LINE);
        cs.setLineWidth(1);
        roundedRect(cs, 18, 18, w - 36, h - 36, 22);
        cs.stroke();
        // Концентрические круги в правом верхнем углу
        withAlpha(cs, 0.10f, () -> {
            cs.setStrokingColor(ACCENT);
            cs.setLineWidth(14);
            for (float r : new float[]{150, 105, 60}) {
                circle(cs, w - 40, h - 40, r);
                cs.stroke();
            }
        });
    }

    private void drawLeftPanel(PDPageContentStream cs, PDFont font, Certificate c, float h) throws IOException {
        float x = 36, y = 36, pw = 232, ph = h - 72;
        cs.setNonStrokingColor(INK);
        roundedRect(cs, x, y, pw, ph, 18);
        cs.fill();

        // Логотип: салатовый квадрат с тёмным курсором
        float lx = x + 26, ly = y + ph - 26 - 40;
        cs.setNonStrokingColor(LIME);
        roundedRect(cs, lx, ly, 40, 40, 11);
        cs.fill();
        cs.setNonStrokingColor(INK);
        float s = 40 / 32f;
        for (int i = 0; i < CURSOR.length; i++) {
            float px = lx + CURSOR[i][0] * s, py = ly + 40 - CURSOR[i][1] * s;
            if (i == 0) cs.moveTo(px, py); else cs.lineTo(px, py);
        }
        cs.closePath();
        cs.fill();
        text(cs, font, 22, lx + 52, ly + 12, "курсор", WHITE, 0, true);
        float wordW = width(font, 22, "курсор", 0);
        text(cs, font, 22, lx + 52 + wordW + 1, ly + 12, "_", LIME, 0, true);

        float cx = x + pw / 2, cy = y + ph / 2 - 6;
        cs.setNonStrokingColor(LIME);
        circle(cs, cx, cy, 62);
        cs.fill();
        cs.setStrokingColor(INK);
        cs.setLineWidth(1.2f);
        withAlpha(cs, 0.35f, () -> {
            circle(cs, cx, cy, 52);
            cs.stroke();
        });
        String score = c.getScore() + "%";
        centered(cs, font, 30, cx, cy - 4, score, INK, 0, true);
        centered(cs, font, 7.5f, cx, cy - 20, "РЕЗУЛЬТАТ ТЕСТА", INK, 1.2f, false);

        text(cs, font, 8, x + 26, y + 48, "ТРЕНАЖЁР ПРОГРАММИРОВАНИЯ", LIME, 1.6f, false);
        text(cs, font, 9, x + 26, y + 32, "Задачи с автопроверкой кода", new Color(0xA5, 0xA4, 0xB2), 0, false);
    }

    private void drawBody(PDPageContentStream cs, PDFont font, Certificate c, float w, float h) throws IOException {
        float left = 312, right = w - 56, maxW = right - left;
        float y = h - 108;

        text(cs, font, 11, left, y, "СЕРТИФИКАТ", ACCENT, 3.2f, true);
        y -= 18;
        text(cs, font, 12, left, y, "о прохождении курса", MUTED, 0, false);

        y -= 58;
        text(cs, font, 12, left, y, "Настоящим подтверждается, что", MUTED, 0, false);

        String name = c.getStudentName() == null || c.getStudentName().isBlank() ? "Ученик" : c.getStudentName();
        float nameSize = 36;
        while (nameSize > 20 && width(font, nameSize, name, 0) > maxW) nameSize -= 1;
        y -= nameSize + 14;
        float nameW = Math.min(width(font, nameSize, name, 0), maxW);
        cs.setNonStrokingColor(LIME);
        roundedRect(cs, left - 6, y - nameSize * 0.18f, nameW + 12, nameSize * 0.55f, 4);
        cs.fill();
        text(cs, font, nameSize, left, y, name, INK, 0, true);

        y -= 34;
        text(cs, font, 12, left, y, "успешно прошёл(а) курс", MUTED, 0, false);

        List<String> title = wrap(font, 19, "«" + c.getCourseTitle() + "»", maxW, 2);
        for (String line : title) {
            y -= 27;
            text(cs, font, 19, left, y, line, INK, 0, true);
        }

        float base = 96;
        cs.setStrokingColor(LINE);
        cs.setLineWidth(1);
        cs.moveTo(left, base + 44);
        cs.lineTo(right, base + 44);
        cs.stroke();

        String[][] cols = {
                {"ДАТА ВЫДАЧИ", c.getIssuedAt().format(DATE_FORMAT)},
                {"НОМЕР СЕРТИФИКАТА", c.getCertificateNumber()},
        };
        float colX = left;
        for (String[] col : cols) {
            text(cs, font, 7.5f, colX, base + 22, col[0], MUTED, 1.4f, false);
            text(cs, font, 12.5f, colX, base + 4, col[1], INK, 0, true);
            colX += Math.max(150, width(font, 12.5f, col[1], 0) + 40);
        }
        text(cs, font, 8.5f, left, 52, "Проверить подлинность: " + verifyBaseUrl + c.getCertificateNumber(), ACCENT, 0, false);
    }

    private interface Draw {
        void run() throws IOException;
    }

    private void withAlpha(PDPageContentStream cs, float alpha, Draw draw) throws IOException {
        PDExtendedGraphicsState gs = new PDExtendedGraphicsState();
        gs.setStrokingAlphaConstant(alpha);
        gs.setNonStrokingAlphaConstant(alpha);
        cs.saveGraphicsState();
        cs.setGraphicsStateParameters(gs);
        draw.run();
        cs.restoreGraphicsState();
    }

    private static float width(PDFont font, float size, String s, float spacing) throws IOException {
        return font.getStringWidth(s) / 1000 * size + spacing * Math.max(0, s.length() - 1);
    }

    /** bold — полужирный обводкой контура: в проекте один шрифт DejaVuSans без начертаний */
    private void text(PDPageContentStream cs, PDFont font, float size, float x, float y, String s, Color color, float spacing, boolean bold) throws IOException {
        cs.beginText();
        cs.setFont(font, size);
        cs.setNonStrokingColor(color);
        if (bold) {
            cs.setRenderingMode(RenderingMode.FILL_STROKE);
            cs.setStrokingColor(color);
            cs.setLineWidth(size * 0.035f);
        } else {
            cs.setRenderingMode(RenderingMode.FILL);
        }
        cs.setCharacterSpacing(spacing);
        cs.newLineAtOffset(x, y);
        cs.showText(s);
        cs.endText();
        cs.setCharacterSpacing(0);
    }

    private void centered(PDPageContentStream cs, PDFont font, float size, float cx, float y, String s, Color color, float spacing, boolean bold) throws IOException {
        text(cs, font, size, cx - width(font, size, s, spacing) / 2, y, s, color, spacing, bold);
    }

    private static List<String> wrap(PDFont font, float size, String s, float maxW, int maxLines) throws IOException {
        List<String> lines = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        for (String word : s.split(" ")) {
            String next = cur.isEmpty() ? word : cur + " " + word;
            if (width(font, size, next, 0) <= maxW || cur.isEmpty()) {
                cur = new StringBuilder(next);
            } else {
                lines.add(cur.toString());
                cur = new StringBuilder(word);
            }
        }
        if (!cur.isEmpty()) lines.add(cur.toString());
        if (lines.size() > maxLines) {
            List<String> cut = new ArrayList<>(lines.subList(0, maxLines));
            String last = cut.get(maxLines - 1);
            while (width(font, size, last + "…»", 0) > maxW && last.length() > 1) last = last.substring(0, last.length() - 1);
            cut.set(maxLines - 1, last + "…»");
            return cut;
        }
        return lines;
    }

    private static void roundedRect(PDPageContentStream cs, float x, float y, float w, float h, float r) throws IOException {
        float k = 0.5523f * r;
        cs.moveTo(x + r, y);
        cs.lineTo(x + w - r, y);
        cs.curveTo(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
        cs.lineTo(x + w, y + h - r);
        cs.curveTo(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h);
        cs.lineTo(x + r, y + h);
        cs.curveTo(x + r - k, y + h, x, y + h - r + k, x, y + h - r);
        cs.lineTo(x, y + r);
        cs.curveTo(x, y + r - k, x + r - k, y, x + r, y);
        cs.closePath();
    }

    private static void circle(PDPageContentStream cs, float cx, float cy, float r) throws IOException {
        float k = 0.5523f * r;
        cs.moveTo(cx + r, cy);
        cs.curveTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r);
        cs.curveTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy);
        cs.curveTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r);
        cs.curveTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy);
        cs.closePath();
    }
}
