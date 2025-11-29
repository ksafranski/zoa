export class Particle {
  private x: number;
  private y: number;
  private vx: number;
  private vy: number;
  private radius: number;
  private opacity: number;
  private maxWidth: number;
  private maxHeight: number;
  private driftChangeTimer: number = 0;
  private driftChangeInterval: number = 3000 + Math.random() * 4000; // Change drift every 3-7 seconds

  constructor(x: number, y: number, maxWidth: number, maxHeight: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
    
    // Very small radius (0.5 to 2.5 pixels) - slightly larger max for variety
    this.radius = 0.5 + Math.random() * 2.0;
    
    // Very faint opacity (0.05 to 0.15)
    this.opacity = 0.05 + Math.random() * 0.1;
    
    // Speed scales with size for depth effect (larger = faster, closer to viewer)
    // Normalize radius to 0-1 range, then scale speed
    const sizeNormalized = (this.radius - 0.5) / 2.0; // 0 to 1
    const baseSpeed = 0.002;
    const speedMultiplier = 1.0 + sizeNormalized * 3.0; // 1x to 4x speed based on size
    
    // Random drift direction with size-based speed
    const angle = Math.random() * Math.PI * 2;
    const speed = baseSpeed * speedMultiplier; // Larger particles move 2-4x faster
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public update(deltaTime: number): void {
    // Update drift change timer
    this.driftChangeTimer += deltaTime;
    
    // Randomly change drift direction (maintain size-based speed)
    if (this.driftChangeTimer >= this.driftChangeInterval) {
      // Recalculate speed based on size for depth effect
      const sizeNormalized = (this.radius - 0.5) / 2.0;
      const baseSpeed = 0.002;
      const speedMultiplier = 1.0 + sizeNormalized * 3.0;
      
      const angle = Math.random() * Math.PI * 2;
      const speed = baseSpeed * speedMultiplier;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      
      this.driftChangeTimer = 0;
      this.driftChangeInterval = 3000 + Math.random() * 4000;
    }
    
    // Update position
    this.x += this.vx * deltaTime;
    this.y += this.vy * deltaTime;
    
    // Wrap around edges instead of bouncing
    if (this.x < 0) this.x = this.maxWidth;
    if (this.x > this.maxWidth) this.x = 0;
    if (this.y < 0) this.y = this.maxHeight;
    if (this.y > this.maxHeight) this.y = 0;
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalAlpha = this.opacity;
    
    // Draw as a simple circle with white color
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
  }
}

