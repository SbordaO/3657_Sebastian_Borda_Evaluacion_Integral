<?php
declare(strict_types=1);

namespace App\Core;

/**
 * Emite y verifica tokens JWT firmados con HMAC-SHA256 (HS256).
 * No almacena sesiones: el token incluye su propia fecha de expiración.
 */
final class Jwt
{
    private static function secret(): string
    {
        $secret = (string)($_ENV['JWT_SECRET'] ?? '');
        if (strlen($secret) < 32) {
            throw new \RuntimeException('JWT_SECRET no está configurado o es demasiado corto.');
        }
        return $secret;
    }

    private static function encode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    private static function decode(string $value): string|false
    {
        $base64 = strtr($value, '-_', '+/');
        $base64 .= str_repeat('=', (4 - strlen($base64) % 4) % 4);
        return base64_decode($base64, true);
    }

    public static function issue(array $claims): string
    {
        $now = time();
        $ttl = max(300, (int)($_ENV['JWT_TTL'] ?? 7200));
        $issuer = (string)($_ENV['JWT_ISSUER'] ?? 'yasnails-api');

        $header = ['typ' => 'JWT', 'alg' => 'HS256'];
        $payload = $claims + [
            'iss' => $issuer,
            'iat' => $now,
            'exp' => $now + $ttl,
        ];

        $first = self::encode(json_encode($header, JSON_THROW_ON_ERROR));
        $second = self::encode(json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        $signature = hash_hmac('sha256', $first . '.' . $second, self::secret(), true);

        return $first . '.' . $second . '.' . self::encode($signature);
    }

    public static function verify(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) return null;

        [$encodedHeader, $encodedPayload, $encodedSignature] = $parts;
        $headerJson = self::decode($encodedHeader);
        $payloadJson = self::decode($encodedPayload);
        $signature = self::decode($encodedSignature);
        if ($headerJson === false || $payloadJson === false || $signature === false) return null;

        try {
            $header = json_decode($headerJson, true, 512, JSON_THROW_ON_ERROR);
            $claims = json_decode($payloadJson, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return null;
        }

        if (!is_array($header) || ($header['alg'] ?? null) !== 'HS256') return null;
        if (!is_array($claims)) return null;

        $expected = hash_hmac('sha256', $encodedHeader . '.' . $encodedPayload, self::secret(), true);
        if (!hash_equals($expected, $signature)) return null;

        $now = time();
        if (!isset($claims['exp']) || !is_numeric($claims['exp']) || (int)$claims['exp'] <= $now) return null;
        if (($claims['iss'] ?? null) !== (string)($_ENV['JWT_ISSUER'] ?? 'yasnails-api')) return null;
        if (!isset($claims['sub'], $claims['role']) || !ctype_digit((string)$claims['sub']) || (int)$claims['sub'] < 1) return null;

        return $claims;
    }
}
