using Microsoft.EntityFrameworkCore;
using WeddingApi.Entities;

namespace WeddingApi.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<AdminUser> AdminUsers => Set<AdminUser>();
    public DbSet<Rsvp> Rsvps => Set<Rsvp>();
    public DbSet<Guest> Guests => Set<Guest>();
    public DbSet<WeddingTable> WeddingTables => Set<WeddingTable>();
    public DbSet<Zone> Zones => Set<Zone>();
    public DbSet<FloorElement> FloorElements => Set<FloorElement>();
    public DbSet<GuestbookEntry> GuestbookEntries => Set<GuestbookEntry>();
    public DbSet<Photo> Photos => Set<Photo>();
    public DbSet<PreweddingPhoto> PreweddingPhotos => Set<PreweddingPhoto>();
    public DbSet<GiftNotice> GiftNotices => Set<GiftNotice>();
    public DbSet<AppSetting> AppSettings => Set<AppSetting>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Rsvp>(entity =>
        {
            entity.ToTable("rsvps");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).UseIdentityColumn();

            entity.Property(e => e.Name)
                .HasMaxLength(120)
                .IsRequired();

            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .IsRequired();

            entity.Property(e => e.Dietary)
                .HasMaxLength(300)
                .IsRequired(false);

            entity.Property(e => e.Message)
                .HasMaxLength(1000)
                .IsRequired(false);

            entity.Property(e => e.Side)
                .HasMaxLength(10)
                .IsRequired(false);

            entity.Property(e => e.CreatedAt).IsRequired();
            entity.Property(e => e.UpdatedAt).IsRequired();
            entity.Property(e => e.DeletedAt).IsRequired(false);

            // Automatically excludes soft-deleted rows from all queries
            entity.HasQueryFilter(e => e.DeletedAt == null);

            entity.HasIndex(e => e.CreatedAt);
        });

        modelBuilder.Entity<Guest>(entity =>
        {
            entity.ToTable("guests");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).UseIdentityColumn();

            entity.Property(e => e.Name)
                .HasMaxLength(120)
                .IsRequired();

            entity.Property(e => e.Label).HasMaxLength(100);

            entity.Property(e => e.SortOrder).IsRequired();
            entity.Property(e => e.CreatedAt).IsRequired();
            entity.Property(e => e.UpdatedAt).IsRequired();

            entity.HasOne(e => e.Rsvp)
                .WithMany(r => r.Guests)
                .HasForeignKey(e => e.RsvpId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(e => e.Table)
                .WithMany(t => t.Guests)
                .HasForeignKey(e => e.TableId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(e => e.RsvpId);
            entity.HasIndex(e => e.TableId);
        });

        modelBuilder.Entity<FloorElement>(entity =>
        {
            entity.ToTable("floor_elements");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).UseIdentityColumn();
            entity.Property(e => e.Label).HasMaxLength(100).IsRequired();
            entity.Property(e => e.Shape).HasMaxLength(20).IsRequired();
            entity.Property(e => e.Rotation).HasDefaultValue(0.0);
            entity.Property(e => e.CreatedAt).IsRequired();
            entity.Property(e => e.UpdatedAt).IsRequired();
        });

        modelBuilder.Entity<Zone>(entity =>
        {
            entity.ToTable("zones");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).UseIdentityColumn();
            entity.Property(e => e.Name).HasMaxLength(50).IsRequired();
            entity.Property(e => e.Directions).HasMaxLength(200).IsRequired(false);
            entity.Property(e => e.CreatedAt).IsRequired();
            entity.Property(e => e.UpdatedAt).IsRequired();
            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<WeddingTable>(entity =>
        {
            entity.HasOne(e => e.Zone)
                .WithMany(z => z.Tables)
                .HasForeignKey(e => e.ZoneId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.ToTable("wedding_tables");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).UseIdentityColumn();

            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .IsRequired();

            entity.Property(e => e.Capacity).IsRequired();

            entity.Property(e => e.Shape)
                .HasMaxLength(20)
                .IsRequired()
                .HasDefaultValue("circle");

            entity.Property(e => e.PositionX).HasDefaultValue(0.0);
            entity.Property(e => e.PositionY).HasDefaultValue(0.0);

            entity.Property(e => e.CreatedAt).IsRequired();
            entity.Property(e => e.UpdatedAt).IsRequired();
        });

        modelBuilder.Entity<AdminUser>(entity =>
        {
            entity.ToTable("admin_users");
            entity.HasKey(e => e.Username);
            entity.Property(e => e.Username).HasMaxLength(50).IsRequired();
            entity.Property(e => e.PasswordHash).HasMaxLength(200).IsRequired();
            entity.Property(e => e.Role).HasMaxLength(20).IsRequired().HasDefaultValue("viewer");
            entity.Property(e => e.UpdatedAt).IsRequired();
        });

        modelBuilder.Entity<GuestbookEntry>(entity =>
        {
            entity.ToTable("guestbook_entries");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).UseIdentityColumn();

            entity.Property(e => e.Name)
                .HasMaxLength(120)
                .IsRequired();

            entity.Property(e => e.Message)
                .HasMaxLength(2000)
                .IsRequired();

            entity.Property(e => e.ImageUrls)
                .HasMaxLength(3000)
                .IsRequired(false);

            entity.Property(e => e.PostcardId).IsRequired(false);

            entity.Property(e => e.CreatedAt).IsRequired();
            entity.Property(e => e.UpdatedAt).IsRequired();
            entity.Property(e => e.DeletedAt).IsRequired(false);

            entity.HasQueryFilter(e => e.DeletedAt == null);
            entity.HasIndex(e => e.CreatedAt);
        });

        modelBuilder.Entity<Photo>(entity =>
        {
            entity.ToTable("photos");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasDefaultValueSql("gen_random_uuid()");

            entity.Property(e => e.DeviceId)
                .HasColumnName("device_id")
                .HasMaxLength(100)
                .IsRequired();

            entity.Property(e => e.DisplayName)
                .HasColumnName("display_name")
                .HasMaxLength(120)
                .IsRequired();

            entity.Property(e => e.FilePath)
                .HasColumnName("file_path")
                .HasMaxLength(500)
                .IsRequired();

            entity.Property(e => e.ThumbPath)
                .HasColumnName("thumb_path")
                .HasMaxLength(500)
                .IsRequired();

            entity.Property(e => e.FilterName)
                .HasColumnName("filter_name")
                .HasMaxLength(30)
                .IsRequired()
                .HasDefaultValue("none");

            entity.Property(e => e.CreatedAt)
                .HasColumnName("created_at")
                .IsRequired()
                .HasDefaultValueSql("now()");

            entity.HasIndex(e => e.DeviceId).HasDatabaseName("idx_photos_device_id");
            entity.HasIndex(e => e.CreatedAt).HasDatabaseName("idx_photos_created_at").IsDescending();
        });

        modelBuilder.Entity<PreweddingPhoto>(entity =>
        {
            entity.ToTable("prewedding_photos");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasDefaultValueSql("gen_random_uuid()");

            entity.Property(e => e.FullPath)
                .HasColumnName("full_path")
                .HasMaxLength(500)
                .IsRequired();

            entity.Property(e => e.ThumbPath)
                .HasColumnName("thumb_path")
                .HasMaxLength(500)
                .IsRequired();

            entity.Property(e => e.Width).HasColumnName("width").IsRequired();
            entity.Property(e => e.Height).HasColumnName("height").IsRequired();

            entity.Property(e => e.Title)
                .HasColumnName("title")
                .HasMaxLength(200)
                .IsRequired(false);

            entity.Property(e => e.Caption)
                .HasColumnName("caption")
                .HasMaxLength(200)
                .IsRequired(false);

            entity.Property(e => e.TileSize)
                .HasColumnName("tile_size")
                .HasMaxLength(10)
                .IsRequired(false);

            entity.Property(e => e.SortOrder)
                .HasColumnName("sort_order")
                .IsRequired();

            entity.Property(e => e.CreatedAt)
                .HasColumnName("created_at")
                .IsRequired()
                .HasDefaultValueSql("now()");

            entity.HasIndex(e => e.SortOrder).HasDatabaseName("idx_prewedding_photos_sort_order");
        });

        modelBuilder.Entity<GiftNotice>(entity =>
        {
            entity.ToTable("gift_notices");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Giver)
                .HasColumnName("giver")
                .HasMaxLength(120)
                .IsRequired();

            entity.Property(e => e.TransferredAt).HasColumnName("transferred_at").IsRequired();

            entity.Property(e => e.Amount)
                .HasColumnName("amount")
                .HasPrecision(12, 2)
                .IsRequired(false);

            entity.Property(e => e.SlipPath)
                .HasColumnName("slip_path")
                .HasMaxLength(100)
                .IsRequired(false);

            entity.Property(e => e.Verified).HasColumnName("verified").IsRequired();

            // Default keeps old rows and older API builds (which never send it) on "transfer"
            entity.Property(e => e.Type)
                .HasColumnName("type")
                .HasMaxLength(16)
                .IsRequired()
                .HasDefaultValue(GiftTypes.Transfer);

            entity.Property(e => e.SouvenirAddress)
                .HasColumnName("souvenir_address")
                .HasMaxLength(500)
                .IsRequired(false);

            entity.Property(e => e.CreatedAt)
                .HasColumnName("created_at")
                .IsRequired()
                .HasDefaultValueSql("now()");

            entity.HasIndex(e => e.TransferredAt).HasDatabaseName("idx_gift_notices_transferred_at");
        });

        modelBuilder.Entity<AppSetting>(entity =>
        {
            entity.ToTable("app_settings");
            entity.HasKey(e => e.Key);
            entity.Property(e => e.Key).HasColumnName("key").HasMaxLength(100);
            entity.Property(e => e.Value).HasColumnName("value").IsRequired();
            entity.Property(e => e.UpdatedAt).HasColumnName("updated_at").IsRequired();
        });
    }
}
