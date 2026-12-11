using System.Net;
using System.Net.Mail;
using ControleViagensAPI.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ControleViagensAPI.Services;

public class EmailSettings
{
    public bool Enabled { get; set; }
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; } = 587;
    public bool UseSsl { get; set; } = true;
    public string User { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string From { get; set; } = string.Empty;
    public string FromName { get; set; } = "Controle de Viagens";
    public string SecurityMode { get; set; } = "tls";
}

public interface IEmailService
{
    Task SendAsync(string toEmail, string subject, string htmlBody);
    Task SendWithSettingsAsync(EmailSettings settings, string toEmail, string subject, string htmlBody);
}

public class EmailService : IEmailService
{
    private readonly EmailSettings _fallback;
    private readonly ApplicationDbContext _db;
    private readonly ILogger<EmailService> _logger;

    public EmailService(IOptions<EmailSettings> options, ApplicationDbContext db, ILogger<EmailService> logger)
    {
        _fallback = options.Value;
        _db = db;
        _logger = logger;
    }

    public async Task SendAsync(string toEmail, string subject, string htmlBody)
    {
        var settings = await ResolveSettingsAsync();
        await SendWithSettingsAsync(settings, toEmail, subject, htmlBody);
    }

    public async Task SendWithSettingsAsync(EmailSettings settings, string toEmail, string subject, string htmlBody)
    {
        if (!settings.Enabled || string.IsNullOrWhiteSpace(settings.Host))
        {
            _logger.LogWarning("E-mail não enviado (SMTP desabilitado ou não configurado). Destino: {Email}, Assunto: {Subject}", toEmail, subject);
            throw new InvalidOperationException("SMTP não está habilitado ou o servidor não foi configurado.");
        }

        var fromAddress = string.IsNullOrWhiteSpace(settings.From) ? settings.User : settings.From;
        if (string.IsNullOrWhiteSpace(fromAddress))
        {
            throw new InvalidOperationException("Informe o e-mail remetente (De) nas configurações SMTP.");
        }

        using var message = new MailMessage
        {
            From = new MailAddress(fromAddress, settings.FromName),
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
        };
        message.To.Add(toEmail);

        var enableSsl = settings.SecurityMode != "none";
        using var client = new SmtpClient(settings.Host, settings.Port)
        {
            EnableSsl = enableSsl,
            DeliveryMethod = SmtpDeliveryMethod.Network,
        };

        if (!string.IsNullOrWhiteSpace(settings.User))
        {
            client.Credentials = new NetworkCredential(settings.User, settings.Password);
        }

        await client.SendMailAsync(message);
    }

    private async Task<EmailSettings> ResolveSettingsAsync()
    {
        try
        {
            var config = await _db.Configurations.AsNoTracking().FirstOrDefaultAsync();
            if (config != null && config.SmtpEnabled == true && !string.IsNullOrWhiteSpace(config.SmtpHost))
            {
                return new EmailSettings
                {
                    Enabled = true,
                    Host = config.SmtpHost ?? string.Empty,
                    Port = config.SmtpPort ?? 587,
                    User = config.SmtpUser ?? string.Empty,
                    Password = config.SmtpPassword ?? string.Empty,
                    From = config.SmtpFrom ?? config.SmtpUser ?? string.Empty,
                    FromName = config.SmtpFromName ?? "Controle de Viagens",
                    SecurityMode = NormalizeSecurityMode(config.SmtpSecurityMode),
                    UseSsl = NormalizeSecurityMode(config.SmtpSecurityMode) != "none",
                };
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Falha ao ler SMTP do banco; usando appsettings.");
        }

        return _fallback;
    }

    public static string NormalizeSecurityMode(string? mode)
    {
        var m = (mode ?? "tls").Trim().ToLowerInvariant();
        return m is "none" or "ssl" or "tls" ? m : "tls";
    }
}
