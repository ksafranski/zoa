export class Blob {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private radius: number = 30;
  private maxSpeed: number = 0.15; // pixels per millisecond - slow amoeba movement
  private minSpeed: number = 0.02; // Minimum drift speed - gentle drift
  private accelerationTime: number = 300; // Quick acceleration phase (ms)
  private decelerationTime: number = 3500; // Long, slow deceleration phase (ms)
  private movePhase: 'accelerating' | 'decelerating' | 'drifting' = 'drifting';
  private phaseTimer: number = 0;
  private targetVx: number = 0;
  private targetVy: number = 0;
  private maxWidth: number;
  private maxHeight: number;
  private morphTime: number = 0; // Time for morphing animation
  private numPoints: number = 16; // Number of points for amoeba shape
  private morphAmplitude: number = 8; // How much the shape can morph (subtle)

  constructor(x: number, y: number, maxWidth: number, maxHeight: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public setTarget(x: number, y: number): void {
    // Calculate direction from blob to click point
    const dx = x - this.x;
    const dy = y - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance > 0) {
      // Set target velocity in the direction of the click
      this.targetVx = (dx / distance) * this.maxSpeed;
      this.targetVy = (dy / distance) * this.maxSpeed;
      
      // Start acceleration phase
      this.movePhase = 'accelerating';
      this.phaseTimer = 0;
    }
  }

  public update(deltaTime: number): void {
    // Update morphing animation time
    this.morphTime += deltaTime * 0.001;
    
    // Update phase timer
    this.phaseTimer += deltaTime;
    
    // Handle movement phases
    if (this.movePhase === 'accelerating') {
      // Quick acceleration phase
      const progress = Math.min(1, this.phaseTimer / this.accelerationTime);
      // Ease out curve for smooth acceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      
      this.vx = this.targetVx * eased;
      this.vy = this.targetVy * eased;
      
      // Switch to deceleration phase when acceleration is complete
      if (progress >= 1) {
        this.movePhase = 'decelerating';
        this.phaseTimer = 0;
      }
    } else if (this.movePhase === 'decelerating') {
      // Long deceleration phase
      const progress = Math.min(1, this.phaseTimer / this.decelerationTime);
      // Ease in curve for smooth deceleration
      const eased = 1 - progress;
      
      // Calculate current speed (from maxSpeed down to minSpeed)
      const currentSpeed = this.minSpeed + (this.maxSpeed - this.minSpeed) * eased;
      
      // Apply speed to velocity direction
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (speed > 0.001) {
        const dirX = this.vx / speed;
        const dirY = this.vy / speed;
        this.vx = dirX * currentSpeed;
        this.vy = dirY * currentSpeed;
      }
      
      // Switch to drifting phase when deceleration is complete
      if (progress >= 1) {
        this.movePhase = 'drifting';
      }
    } else {
      // Drifting phase - maintain minimum speed
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (speed > 0.001) {
        const dirX = this.vx / speed;
        const dirY = this.vy / speed;
        this.vx = dirX * this.minSpeed;
        this.vy = dirY * this.minSpeed;
      }
    }

    // Update position
    this.x += this.vx * deltaTime;
    this.y += this.vy * deltaTime;

    // Handle wall collisions with proper angle reflection
    this.handleWallCollisions();
  }

  private handleWallCollisions(): void {
    let hitWall = false;
    
    // Left wall collision
    if (this.x - this.radius < 0) {
      this.x = this.radius;
      this.vx = -this.vx;
      hitWall = true;
    }
    
    // Right wall collision
    if (this.x + this.radius > this.maxWidth) {
      this.x = this.maxWidth - this.radius;
      this.vx = -this.vx;
      hitWall = true;
    }
    
    // Top wall collision
    if (this.y - this.radius < 0) {
      this.y = this.radius;
      this.vy = -this.vy;
      hitWall = true;
    }
    
    // Bottom wall collision
    if (this.y + this.radius > this.maxHeight) {
      this.y = this.maxHeight - this.radius;
      this.vy = -this.vy;
      hitWall = true;
    }
    
    // Switch to drifting phase when hitting a wall
    if (hitWall) {
      this.movePhase = 'drifting';
    }
  }


  public render(ctx: CanvasRenderingContext2D): void {
    // Generate amoeba shape points
    const points: { x: number; y: number }[] = [];
    
    for (let i = 0; i < this.numPoints; i++) {
      const angle = (i / this.numPoints) * Math.PI * 2;
      
      // Use multiple sine waves with different frequencies and phases for organic morphing
      const wave1 = Math.sin(this.morphTime * 0.8 + angle * 2) * 0.5;
      const wave2 = Math.sin(this.morphTime * 1.2 + angle * 3) * 0.3;
      const wave3 = Math.sin(this.morphTime * 0.6 + angle * 5) * 0.2;
      
      // Combine waves for organic variation
      const morphOffset = (wave1 + wave2 + wave3) * this.morphAmplitude;
      const currentRadius = this.radius + morphOffset;
      
      const x = this.x + Math.cos(angle) * currentRadius;
      const y = this.y + Math.sin(angle) * currentRadius;
      
      points.push({ x, y });
    }

    // Create gradient
    const gradient = ctx.createRadialGradient(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      0,
      this.x,
      this.y,
      this.radius + this.morphAmplitude
    );
    gradient.addColorStop(0, '#ff6b9d');
    gradient.addColorStop(0.7, '#c44569');
    gradient.addColorStop(1, '#8b2a4a');

    // Draw amoeba shape
    ctx.fillStyle = gradient;
    ctx.beginPath();
    
    // Use quadratic curves for smooth organic shape
    for (let i = 0; i < points.length; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % points.length];
      const p3 = points[(i + 2) % points.length];
      
      if (i === 0) {
        ctx.moveTo(p1.x, p1.y);
      }
      
      // Calculate control point for smooth curve
      const cpX = p2.x;
      const cpY = p2.y;
      
      ctx.quadraticCurveTo(cpX, cpY, (p2.x + p3.x) / 2, (p2.y + p3.y) / 2);
    }
    
    ctx.closePath();
    ctx.fill();

    // Draw a subtle highlight on the amoeba
    const highlightGradient = ctx.createRadialGradient(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      0,
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      this.radius * 0.6
    );
    highlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
    highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    
    ctx.fillStyle = highlightGradient;
    ctx.beginPath();
    ctx.arc(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      this.radius * 0.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

