using Microsoft.EntityFrameworkCore;
using ControleViagensAPI.Models;
using ControleViagensAPI.Services;
using System.Linq;

namespace ControleViagensAPI.Data
{
    public class ApplicationDbContext : DbContext
    {
        private readonly ITenantProvider _tenant;

        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options, ITenantProvider tenant)
            : base(options)
        {
            _tenant = tenant;
        }

        public DbSet<User> Users { get; set; }
        public DbSet<Role> Roles { get; set; }
        public DbSet<Permission> Permissions { get; set; }
        public DbSet<RolePermission> RolePermissions { get; set; }
        public DbSet<Employee> Employees { get; set; }
        public DbSet<Travel> Travels { get; set; }
        public DbSet<Configuration> Configurations { get; set; }
        public DbSet<Vehicle> Vehicles { get; set; }
        public DbSet<Expense> Expenses { get; set; }
        public DbSet<License> Licenses { get; set; }
        public DbSet<RefreshToken> RefreshTokens { get; set; }
        public DbSet<UserLicense> UserLicenses { get; set; }
        public DbSet<UserSettings> UserSettings { get; set; }
        public DbSet<AuditLog> AuditLogs { get; set; }
        public DbSet<EmployeeReimbursement> EmployeeReimbursements { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Configuração da chave composta para RolePermission
            modelBuilder.Entity<RolePermission>()
                .ToTable("rolepermissions")
                .HasKey(rp => new { rp.RoleId, rp.PermissionId });

            modelBuilder.Entity<RolePermission>()
                .HasOne(rp => rp.Role)
                .WithMany(r => r.RolePermissions)
                .HasForeignKey(rp => rp.RoleId);

            modelBuilder.Entity<RolePermission>()
                .HasOne(rp => rp.Permission)
                .WithMany(p => p.RolePermissions)
                .HasForeignKey(rp => rp.PermissionId);

            modelBuilder.Entity<User>()
                .HasOne(u => u.Role)
                .WithMany(r => r.Users)
                .HasForeignKey(u => u.RoleId);

            modelBuilder.Entity<Employee>()
                .HasOne(e => e.User)
                .WithOne(u => u.Employee)
                .HasForeignKey<Employee>(e => e.UserId);

            modelBuilder.Entity<Travel>()
                .Property(t => t.Expenses)
                .HasColumnType("json");

            modelBuilder.Entity<Configuration>()
                .Property(c => c.CreatedAt)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<Configuration>()
                .Property(c => c.UpdatedAt)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            // UserSettings indexes and relation
            modelBuilder.Entity<UserSettings>()
                .HasIndex(us => us.TenantId);
            modelBuilder.Entity<UserSettings>()
                .HasIndex(us => us.UserId);

            modelBuilder.Entity<UserSettings>()
                .HasOne(us => us.User)
                .WithOne()
                .HasForeignKey<UserSettings>(us => us.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            // EmployeeReimbursement indexes and relations
            modelBuilder.Entity<EmployeeReimbursement>()
                .HasIndex(r => r.TenantId);
            modelBuilder.Entity<EmployeeReimbursement>()
                .HasIndex(r => r.EmployeeId);
            modelBuilder.Entity<EmployeeReimbursement>()
                .HasIndex(r => r.TravelId);
            modelBuilder.Entity<EmployeeReimbursement>()
                .HasIndex(r => r.Date);
            modelBuilder.Entity<EmployeeReimbursement>()
                .HasIndex(r => r.Status);

            modelBuilder.Entity<EmployeeReimbursement>()
                .HasOne(r => r.Employee)
                .WithMany()
                .HasForeignKey(r => r.EmployeeId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<EmployeeReimbursement>()
                .HasOne(r => r.Travel)
                .WithMany()
                .HasForeignKey(r => r.TravelId)
                .OnDelete(DeleteBehavior.SetNull);

            // Filtro global por TenantId para todas entidades BaseEntity
            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                if (typeof(BaseEntity).IsAssignableFrom(entityType.ClrType))
                {
                    var method = typeof(ApplicationDbContext)
                        .GetMethod(nameof(SetTenantFilter), System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)
                        ?.MakeGenericMethod(entityType.ClrType);
                    method?.Invoke(null, new object[] { modelBuilder, _tenant });
                }
            }
        }

        private static void SetTenantFilter<TEntity>(ModelBuilder b, ITenantProvider tenant)
            where TEntity : BaseEntity
        {
            b.Entity<TEntity>().HasQueryFilter(e => !tenant.HasTenant || e.TenantId == tenant.CurrentTenantId);
        }

        public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            var entries = ChangeTracker.Entries<BaseEntity>();
            foreach (var entry in entries)
            {
                if (entry.State == EntityState.Added)
                {
                    if (entry.Entity.TenantId == Guid.Empty && _tenant.HasTenant)
                        entry.Entity.TenantId = _tenant.CurrentTenantId;
                    entry.Entity.CreatedAt = DateTime.UtcNow;
                    entry.Entity.UpdatedAt = DateTime.UtcNow;
                }
                else if (entry.State == EntityState.Modified)
                {
                    entry.Entity.UpdatedAt = DateTime.UtcNow;
                }
            }
            return base.SaveChangesAsync(cancellationToken);
        }
    }
}