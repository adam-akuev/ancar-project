package com.lms.pdf;

import com.lms.model.Certificate;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.io.File;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

class CertificatePdfGeneratorTest {

    private final CertificatePdfGenerator generator = new CertificatePdfGenerator("https://kursor.example/");

    private static Certificate cert(String name, String course) {
        return Certificate.builder()
                .studentName(name)
                .courseTitle(course)
                .score(92)
                .certificateNumber("CERT-8F2A7C19D3E441C0")
                .issuedAt(LocalDateTime.of(2026, 12, 1, 12, 0))
                .build();
    }

    @Test
    void containsAllDetailsOnOneLandscapePage() throws Exception {
        byte[] pdf = generator.generate(cert("Анна Смирнова", "Python с нуля: решаем задачи"));
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            assertEquals(1, doc.getNumberOfPages());
            assertTrue(doc.getPage(0).getMediaBox().getWidth() > doc.getPage(0).getMediaBox().getHeight(), "альбомная ориентация");
            // Картинка для глаз: target/certificate-preview.png (не проверяется, просто удобно открыть)
            ImageIO.write(new PDFRenderer(doc).renderImageWithDPI(0, 110), "png", new File("target/certificate-preview.png"));
            // Текст сравниваем без пробелов: заголовки набраны вразрядку
            String text = new PDFTextStripper().getText(doc).replaceAll("\\s+", "");
            for (String s : new String[]{"СЕРТИФИКАТ", "Анна Смирнова", "Python с нуля", "92%", "1 декабря 2026", "CERT-8F2A7C19D3E441C0", "https://kursor.example/verify/CERT-8F2A7C19D3E441C0"}) {
                assertTrue(text.contains(s.replaceAll("\\s+", "")), "в PDF нет: " + s);
            }
        }
    }

    @Test
    void longNamesAndTitlesStillFit() throws Exception {
        String longCourse = "Алгоритмы и структуры данных для подготовки к техническим собеседованиям в крупные IT-компании с разбором задач";
        byte[] pdf = generator.generate(cert("Константин Константинопольский-Великолепный", longCourse));
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            assertEquals(1, doc.getNumberOfPages());
            String text = new PDFTextStripper().getText(doc);
            assertTrue(text.contains("Константин"));
            assertTrue(text.contains("…»"), "слишком длинное название обрезается многоточием");
        }
    }
}
