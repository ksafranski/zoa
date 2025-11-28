export class SmallBlob {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private radius: number;
  private speed: number; // Constant speed, relative to size
  private maxWidth: number;
  private maxHeight: number;
  private morphTime: number = 0;
  private numPoints: number = 12; // Fewer points for simpler shape
  private morphAmplitude: number; // Scaled by radius
  private directionChangeTimer: number = 0;
  private directionChangeInterval: number = 2000 + Math.random() * 3000; // Change direction every 2-5 seconds

  constructor(x: number, y: number, maxWidth: number, maxHeight: number, mainBlobRadius: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
    
    // Size: 10-30% of main blob
    const sizeRatio = 0.1 + Math.random() * 0.2; // 0.1 to 0.3
    this.radius = mainBlobRadius * sizeRatio;
    
    // Morph amplitude scales with radius (smaller blobs morph less)
    this.morphAmplitude = this.radius * 0.15;
    
    // Speed: base speed relative to size (larger = faster)
    // Base speed is slightly faster than blob's drift speed (0.008)
    // Scale from 0.01 (smallest) to 0.015 (largest)
    const baseSpeed = 0.01;
    const speedRange = 0.005;
    const sizeFactor = (this.radius - mainBlobRadius * 0.1) / (mainBlobRadius * 0.2); // 0 to 1
    this.speed = baseSpeed + speedRange * sizeFactor;
    
    // Initialize random direction
    const angle = Math.random() * Math.PI * 2;
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public getX(): number {
    return this.x;
  }

  public getY(): number {
    return this.y;
  }

  public getRadius(): number {
    return this.radius;
  }

  public update(deltaTime: number, otherSmallBlobs: SmallBlob[], mainBlob: { getX: () => number; getY: () => number; getRadius: () => number } | null): void {
    // Update morphing animation time
    this.morphTime += deltaTime * 0.001;
    
    // Check for nearby entities to avoid
    const avoidanceRadius = this.radius * 4; // Detection radius for avoidance
    let avoidanceX = 0;
    let avoidanceY = 0;
    let hasAvoidance = false;
    
    // Avoid other small blobs
    for (const other of otherSmallBlobs) {
      if (other === this) continue; // Skip self
      
      const dx = other.getX() - this.x;
      const dy = other.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If too close, add avoidance vector
      if (distance < avoidanceRadius && distance > 0) {
        // Normalize and invert (point away from other blob)
        const avoidanceStrength = (avoidanceRadius - distance) / avoidanceRadius; // Stronger when closer
        avoidanceX -= (dx / distance) * avoidanceStrength;
        avoidanceY -= (dy / distance) * avoidanceStrength;
        hasAvoidance = true;
      }
    }
    
    // Avoid main blob
    if (mainBlob) {
      const dx = mainBlob.getX() - this.x;
      const dy = mainBlob.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If too close, add avoidance vector
      if (distance < avoidanceRadius && distance > 0) {
        const avoidanceStrength = (avoidanceRadius - distance) / avoidanceRadius;
        avoidanceX -= (dx / distance) * avoidanceStrength;
        avoidanceY -= (dy / distance) * avoidanceStrength;
        hasAvoidance = true;
      }
    }
    
    // Update direction change timer
    this.directionChangeTimer += deltaTime;
    
    // Check if we need to change direction (randomly, near edges, or for avoidance)
    const margin = this.radius + 5; // Safety margin from edges
    const nearLeftEdge = this.x - margin < 0;
    const nearRightEdge = this.x + margin > this.maxWidth;
    const nearTopEdge = this.y - margin < 0;
    const nearBottomEdge = this.y + margin > this.maxHeight;
    
    const nearEdge = nearLeftEdge || nearRightEdge || nearTopEdge || nearBottomEdge;
    
    // Change direction if near edge, avoidance needed, or timer expired
    if (nearEdge || hasAvoidance || this.directionChangeTimer >= this.directionChangeInterval) {
      // Calculate current direction angle
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      let currentAngle: number;
      if (currentSpeed > 0.001) {
        currentAngle = Math.atan2(this.vy, this.vx);
      } else {
        // If not moving, use a random starting angle
        currentAngle = Math.random() * Math.PI * 2;
      }
      
      // Change direction (maximum 90 degrees from current)
      let newAngle: number;
      
      if (hasAvoidance) {
        // Prioritize avoidance - turn away from nearby entities
        const avoidanceAngle = Math.atan2(avoidanceY, avoidanceX);
        
        // Calculate angle difference (normalized to -PI to PI)
        let angleDiff = avoidanceAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Clamp to maximum 90 degrees (±π/2)
        const maxTurn = Math.PI / 2; // 90 degrees
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        
        newAngle = currentAngle + angleDiff;
      } else if (nearEdge) {
        // When near edge, choose direction away from edges
        let awayX = 0;
        let awayY = 0;
        
        if (nearLeftEdge) awayX += 1;
        if (nearRightEdge) awayX -= 1;
        if (nearTopEdge) awayY += 1;
        if (nearBottomEdge) awayY -= 1;
        
        // Calculate desired angle away from edge
        const desiredAngle = Math.atan2(awayY, awayX);
        
        // Calculate angle difference (normalized to -PI to PI)
        let angleDiff = desiredAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Clamp to maximum 90 degrees (±π/2)
        const maxTurn = Math.PI / 2; // 90 degrees
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        
        newAngle = currentAngle + angleDiff;
      } else {
        // Random direction change within ±90 degrees
        const maxTurn = Math.PI / 2; // 90 degrees
        const randomOffset = (Math.random() - 0.5) * 2 * maxTurn; // ±90 degrees
        newAngle = currentAngle + randomOffset;
      }
      
      this.vx = Math.cos(newAngle) * this.speed;
      this.vy = Math.sin(newAngle) * this.speed;
      
      // Reset timer and set new interval (only if timer expired, not for avoidance)
      if (this.directionChangeTimer >= this.directionChangeInterval) {
        this.directionChangeTimer = 0;
        this.directionChangeInterval = 2000 + Math.random() * 3000;
      }
    }
    
    // Update position
    this.x += this.vx * deltaTime;
    this.y += this.vy * deltaTime;
    
    // Ensure we never touch edges (bounce back if we do)
    if (this.x - this.radius < 0) {
      this.x = this.radius;
      this.vx = Math.abs(this.vx); // Ensure moving right
    }
    if (this.x + this.radius > this.maxWidth) {
      this.x = this.maxWidth - this.radius;
      this.vx = -Math.abs(this.vx); // Ensure moving left
    }
    if (this.y - this.radius < 0) {
      this.y = this.radius;
      this.vy = Math.abs(this.vy); // Ensure moving down
    }
    if (this.y + this.radius > this.maxHeight) {
      this.y = this.maxHeight - this.radius;
      this.vy = -Math.abs(this.vy); // Ensure moving up
    }
  }

  /**
   * Draw small blob shape from points
   */
  private drawBlobShape(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]): void {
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
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Ensure 100% opacity
    const savedAlpha = ctx.globalAlpha;
    ctx.globalAlpha = 1.0;
    
    // Generate shape points with morphing
    const points: { x: number; y: number }[] = [];
    
    for (let i = 0; i < this.numPoints; i++) {
      const angle = (i / this.numPoints) * Math.PI * 2;
      
      // Use simpler morphing than main blob (fewer waves)
      const wave1 = Math.sin(this.morphTime * 0.6 + angle * 2) * 0.5;
      const wave2 = Math.sin(this.morphTime * 0.8 + angle * 3) * 0.3;
      
      // Combine waves for organic variation
      const morphOffset = (wave1 + wave2) * this.morphAmplitude;
      const currentRadius = this.radius + morphOffset;
      
      const x = this.x + Math.cos(angle) * currentRadius;
      const y = this.y + Math.sin(angle) * currentRadius;
      
      points.push({ x, y });
    }

    // Draw blob shape with inner shadow color from main blob
    this.drawBlobShape(ctx, points);
    
    // Background color lightened by 15% from inner shadow (#727282 -> #878795)
    const fillR = parseInt('87', 16);
    const fillG = parseInt('87', 16);
    const fillB = parseInt('95', 16);
    const fillColor = `#${fillR.toString(16).padStart(2, '0')}${fillG.toString(16).padStart(2, '0')}${fillB.toString(16).padStart(2, '0')}`;
    
    ctx.fillStyle = fillColor;
    ctx.fill();
    
    // Draw border with slightly lighter version for visibility
    this.drawBlobShape(ctx, points);
    
    // Border color: restored to original #7a7a8a
    const borderR = parseInt('7a', 16);
    const borderG = parseInt('7a', 16);
    const borderB = parseInt('8a', 16);
    const borderColor = `#${borderR.toString(16).padStart(2, '0')}${borderG.toString(16).padStart(2, '0')}${borderB.toString(16).padStart(2, '0')}`;
    
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    
    // Restore alpha
    ctx.globalAlpha = savedAlpha;
  }
}

