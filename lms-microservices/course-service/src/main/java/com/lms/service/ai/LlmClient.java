package com.lms.service.ai;

import com.fasterxml.jackson.databind.JsonNode;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Клиент любого OpenAI-совместимого API (/chat/completions): OpenRouter, Groq, локальный Ollama и т. п.
 * Настройки — LLM_* в lms-microservices/.env. Без ключа ИИ выключен, подсказки даёт преподаватель.
 * Модели перечисляются через запятую: если первая недоступна или упёрлась в лимит, пробуем следующую.
 *
 * RestClient.Builder — из Spring: запросы к LLM видны в трассировке Zipkin и в метриках http_client_requests.
 * Своя метрика: kursor_llm_requests_seconds{model, outcome=ok|empty|error}.
 */
@Slf4j
@Component
public class LlmClient {

    private final RestClient http;
    private final String apiKey;
    private final List<String> models;
    private final MeterRegistry meters;

    public LlmClient(
            RestClient.Builder builder,
            MeterRegistry meters,
            @Value("${app.llm.base-url:https://openrouter.ai/api/v1}") String baseUrl,
            @Value("${app.llm.api-key:}") String apiKey,
            @Value("${app.llm.models:nvidia/nemotron-3.5-lightning:free,google/gemma-4-31b-it:free,google/gemma-4-26b-a4b-it:free}") String models,
            @Value("${app.llm.timeout-ms:20000}") int timeoutMs
    ) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(timeoutMs);
        this.http = builder.baseUrl(baseUrl.replaceAll("/$", "")).requestFactory(factory).build();
        this.apiKey = apiKey == null ? "" : apiKey.strip();
        this.models = Arrays.stream(models.split(",")).map(String::strip).filter(s -> !s.isEmpty()).toList();
        this.meters = meters;
    }

    public boolean enabled() {
        return !apiKey.isEmpty() && !models.isEmpty();
    }

    /** Ответ первой сработавшей модели или пусто, если ни одна не ответила */
    public Optional<String> chat(String system, String user) {
        if (!enabled()) return Optional.empty();
        for (String model : models) {
            Timer.Sample sample = Timer.start(meters);
            String outcome = "error";
            try {
                JsonNode res = http.post().uri("/chat/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Authorization", "Bearer " + apiKey)
                        .header("X-Title", "Kursor")
                        .body(Map.of(
                                "model", model,
                                "temperature", 0.3,
                                // «думающие» модели (nemotron и др.) тратят часть лимита на рассуждение:
                                // просим рассуждать коротко и не присылать его текст, а лимит берём с запасом
                                // (nemotron даже на low рассуждает ~1000 токенов; бесплатным моделям лимит не стоит денег)
                                "max_tokens", 4000,
                                "reasoning", Map.of("effort", "low", "exclude", true),
                                "messages", List.of(
                                        Map.of("role", "system", "content", system),
                                        Map.of("role", "user", "content", user))))
                        .retrieve()
                        .body(JsonNode.class);
                String text = res == null ? "" : res.path("choices").path(0).path("message").path("content").asText("");
                if (!text.isBlank()) {
                    outcome = "ok";
                    return Optional.of(text);
                }
                outcome = "empty";
                log.warn("LLM {}: пустой ответ (finish_reason={}, токены={})", model,
                        res == null ? null : res.path("choices").path(0).path("finish_reason").asText(),
                        res == null ? null : res.path("usage").path("completion_tokens_details"));
            } catch (Exception e) {
                log.warn("LLM {} недоступна: {}", model, e.getMessage());
            } finally {
                sample.stop(Timer.builder("kursor.llm.requests")
                        .description("Запросы к LLM ИИ-наставника")
                        .tag("model", model)
                        .tag("outcome", outcome)
                        .register(meters));
            }
        }
        return Optional.empty();
    }
}
