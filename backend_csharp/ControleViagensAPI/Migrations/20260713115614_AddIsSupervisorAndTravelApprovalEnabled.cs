using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ControleViagensAPI.Migrations
{
    /// <inheritdoc />
    public partial class AddIsSupervisorAndTravelApprovalEnabled : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsSupervisor",
                table: "Employees",
                type: "tinyint(1)",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "TravelApprovalEnabled",
                table: "Configurations",
                type: "tinyint(1)",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsSupervisor",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "TravelApprovalEnabled",
                table: "Configurations");
        }
    }
}
