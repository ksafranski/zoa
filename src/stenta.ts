export class Stenta {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private bodyRadius: number; // Base width/radius of body
  private bodyLength: number; // Total length of body
  private frontRadius: number; // Radius of rounded front
  private tailLength: number; // Length of tail portion (back part that tapers)
  private speed: number; // Movement speed
  private maxWidth: number;
  private maxHeight: number;
  private morphTime: number = 0;
  private directionChangeTimer: number = 0;
  private directionChangeInterval: number = 3000 + Math.random() * 4000; // Change direction every 3-7 seconds (slower)
  private fadeOutTimer: number = 0;
  private isFadingOut: boolean = false;
  private baseSpeed: number;
  public hasBeenScored: boolean = false;
  private currentSpeed: number;
  private pullForceX: number = 0;
  private pullForceY: number = 0;
  private isBeingPulled: boolean = false;
  private fillR: number;
  private fillG: number;
  private fillB: number;
  private borderR: number;
  private borderG: number;
  private borderB: number;
  private previousMovementAngle: number = 0;
  private smoothedMovementAngle: number = 0;
  private isTurning: boolean = false;
  private turnThreshold: number = Math.PI / 60; // ~3 degrees - slower turns
  private wavePhase: number = 0;
  private waveSpeed: number;
  private waveAmplitude: number;
  private tailWavePhase: number = 0;
  private tailWaveSpeed: number;
  private morphPhase1: number = 0;
  private morphPhase2: number = 0;
  private morphPhase3: number = 0;
  private morphSpeed1: number;
  private morphSpeed2: number;
  private morphSpeed3: number;
  private morphFrequency1: number;
  private morphFrequency2: number;
  private morphFrequency3: number;
  private turnCurve: number = 0; // Current curve amount for turning (0 = straight)
  private targetTurnCurve: number = 0; // Target curve amount
  private turnDirection: number = 0; // Direction of turn (-1 left, +1 right, 0 straight)
  private swimmingWavePhase: number = 0; // Phase for propagating swimming wave
  private swimmingWaveSpeed: number; // Speed of wave propagation
  private swimmingWaveAmplitude: number = 0; // Amplitude of swimming wave
  private targetSwimmingWaveAmplitude: number = 0; // Target amplitude
  private hairPositions: Map<number, { currentX: number; currentY: number }> = new Map(); // Track smooth positions for each hair

  constructor(x: number, y: number, maxWidth: number, maxHeight: number, mainBlobRadius: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
    
    // Size: ~3x the largest worm size (largest worm is ~49% of blob radius with 3:1 aspect)
    // So stenta body radius is ~1.47 * mainBlobRadius (3x the largest worm radius)
    const sizeRatio = 1.47;
    this.bodyRadius = mainBlobRadius * sizeRatio;
    
    // Total length including rounded front and pointed tail
    // Much longer and thinner - like a stretched Zoa
    this.bodyLength = this.bodyRadius * 4.5; // Very elongated
    
    // Front radius (rounded front like Zoa) - make it more prominent
    this.frontRadius = this.bodyRadius * 0.8; // Rounded front, more like Zoa's circular shape
    
    // Tail length is part of bodyLength - the back portion that tapers to point
    this.tailLength = this.bodyLength * 0.4; // Back 40% tapers to point
    
    // Pinkish color
    this.fillR = parseInt('FF', 16);  // 255 (pinkish)
    this.fillG = parseInt('C0', 16);  // 192 (pinkish)
    this.fillB = parseInt('E0', 16);  // 224 (pinkish)
    
    // Calculate border color (darker version)
    this.borderR = Math.max(0, this.fillR - 40);
    this.borderG = Math.max(0, this.fillG - 40);
    this.borderB = Math.max(0, this.fillB - 40);
    
    // Speed: faster forward movement, but slower turning
    this.baseSpeed = 0.020 + Math.random() * 0.005; // 0.020 to 0.025 (much faster forward movement)
    this.currentSpeed = this.baseSpeed;
    this.speed = this.currentSpeed;
    
    // Wave parameters for body morphing
    this.waveSpeed = 0.0015 + Math.random() * 0.0005; // Slower wave for graceful movement
    this.waveAmplitude = 0.08 + Math.random() * 0.04; // 0.08 to 0.12 radians (subtle wave)
    
    // Tail wave parameters
    this.tailWaveSpeed = 0.002 + Math.random() * 0.001;
    
    // Swimming wave parameters for snake/eel-like motion
    this.swimmingWavePhase = Math.random() * Math.PI * 2;
    this.swimmingWaveSpeed = 0.003 + Math.random() * 0.002; // Wave propagation speed
    
    // Multiple morphing wave phases for continuous edge morphing
    this.morphPhase1 = Math.random() * Math.PI * 2;
    this.morphPhase2 = Math.random() * Math.PI * 2;
    this.morphPhase3 = Math.random() * Math.PI * 2;
    this.morphSpeed1 = 0.002 + Math.random() * 0.001; // Different speeds for complex motion
    this.morphSpeed2 = 0.0015 + Math.random() * 0.001;
    this.morphSpeed3 = 0.003 + Math.random() * 0.0015;
    this.morphFrequency1 = 2 + Math.random() * 2; // Wave frequency along length
    this.morphFrequency2 = 3 + Math.random() * 2;
    this.morphFrequency3 = 1.5 + Math.random() * 1;
    
    // Initialize random direction
    const angle = Math.random() * Math.PI * 2;
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
    this.previousMovementAngle = angle;
    this.smoothedMovementAngle = angle;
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
    // Return the total size for collision detection
    return Math.max(this.frontRadius, this.bodyLength);
  }

  // Get avoidance margin for a point - stronger near the head (front)
  public getAvoidanceMarginForPoint(pointX: number, pointY: number): number {
    // Transform point to stenta's local coordinate system
    const dx = pointX - this.x;
    const dy = pointY - this.y;
    
    // Rotate point to align with stenta's orientation
    const angle = -this.smoothedMovementAngle;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;
    
    const halfLength = this.bodyLength / 2;
    const frontMostX = halfLength;
    
    // Calculate position along body (0 = front/head, 1 = tail)
    const t = (frontMostX - localX) / this.bodyLength;
    
    // Base avoidance margin (similar to zoa avoidance radius)
    const baseMargin = 120; // Similar to zoa's 100px avoidance radius
    
    // Stronger avoidance near head - exponential falloff from front to back
    // Head (t=0): full margin, Tail (t=1): reduced margin
    const headMultiplier = 1.5; // Head is 1.5x more dangerous
    const tailMultiplier = 0.6; // Tail is less dangerous
    const positionFactor = headMultiplier - (headMultiplier - tailMultiplier) * t;
    
    // Clamp t to valid range for calculation
    const clampedT = Math.max(0, Math.min(1, t));
    const margin = baseMargin * (headMultiplier - (headMultiplier - tailMultiplier) * clampedT);
    
    return margin;
  }

  // Check if a point is near any part of the stenta's elongated body
  public isPointNearBody(pointX: number, pointY: number, avoidanceMargin: number = 0): boolean {
    // Transform point to stenta's local coordinate system
    const dx = pointX - this.x;
    const dy = pointY - this.y;
    
    // Rotate point to align with stenta's orientation (rotate by -angle to get local coords)
    const angle = -this.smoothedMovementAngle;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;
    
    // Get position-specific avoidance margin
    const positionMargin = this.getAvoidanceMarginForPoint(pointX, pointY);
    const totalMargin = positionMargin + avoidanceMargin;
    
    // Check if point is within the bounding box (quick rejection)
    const halfLength = this.bodyLength / 2;
    const maxWidth = this.frontRadius * 0.5;
    const margin = maxWidth + totalMargin;
    
    if (localX < -halfLength - margin || localX > halfLength + margin) {
      return false;
    }
    if (Math.abs(localY) > margin) {
      return false;
    }
    
    // Check distance to body shape
    // The body extends from -bodyLength/2 to +bodyLength/2 along X axis
    const frontMostX = halfLength;
    const tailEndX = -halfLength;
    
    // Calculate width at this X position
    const t = (frontMostX - localX) / this.bodyLength; // 0 to 1 from front to back
    
    if (t < 0 || t > 1) {
      return false; // Outside body length
    }
    
    // Width function matching render method
    const maxWidthT = 0.2;
    let width: number;
    
    if (t < maxWidthT) {
      // Front section
      const frontT = t / maxWidthT;
      const easedT = frontT * frontT * (3 - 2 * frontT);
      width = maxWidth * easedT;
    } else {
      // Taper section
      const taperT = (t - maxWidthT) / (1 - maxWidthT);
      const taperCurve = Math.pow(1 - taperT, 1.5);
      width = maxWidth * taperCurve;
    }
    
    // Check if point is within width (with margin)
    const distanceFromCenterline = Math.abs(localY);
    return distanceFromCenterline <= width + totalMargin;
  }

  public isUnderBlob(mainBlob: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    const dx = mainBlob.getX() - this.x;
    const dy = mainBlob.getY() - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance < mainBlob.getRadius() * 0.8;
  }
  
  public isCollidingWith(mainBlob: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    if (this.hasBeenScored) return false;
    const dx = mainBlob.getX() - this.x;
    const dy = mainBlob.getY() - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const combinedRadius = this.getRadius() + mainBlob.getRadius();
    return distance < combinedRadius;
  }

  public startFadeOut(): void {
    this.hasBeenScored = true;
    this.isFadingOut = true;
    this.fadeOutTimer = 0;
  }

  public getFadeOutProgress(): number {
    if (!this.isFadingOut) return 1.0;
    const fadeDuration = 1;
    return Math.max(0, 1.0 - (this.fadeOutTimer / fadeDuration));
  }

  public shouldRemove(): boolean {
    return this.isFadingOut && this.fadeOutTimer >= 1;
  }

  public applyPullForce(pullX: number, pullY: number): void {
    this.pullForceX = pullX;
    this.pullForceY = pullY;
    this.isBeingPulled = true;
  }

  public clearPullForce(): void {
    this.pullForceX = 0;
    this.pullForceY = 0;
    this.isBeingPulled = false;
  }

  public update(deltaTime: number, otherCreatures: Array<{ getX: () => number; getY: () => number; getRadius: () => number; shouldRemove: () => boolean }>, mainBlob: { getX: () => number; getY: () => number; getRadius: () => number } | null): void {
    if (this.isFadingOut) {
      this.fadeOutTimer += deltaTime;
      return;
    }

    // Update morphing animation time
    this.morphTime += deltaTime * 0.001;
    
    // Update wave phase for body wave animation
    this.wavePhase += deltaTime * this.waveSpeed;
    
    // Update tail wave phase
    this.tailWavePhase += deltaTime * this.tailWaveSpeed;
    
    // Update multiple morphing phases for continuous edge morphing
    this.morphPhase1 += deltaTime * this.morphSpeed1;
    this.morphPhase2 += deltaTime * this.morphSpeed2;
    this.morphPhase3 += deltaTime * this.morphSpeed3;
    
    // Calculate current movement angle FIRST (needed for turning detection)
    const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    let currentMovementAngle: number;
    if (currentSpeed > 0.001) {
      currentMovementAngle = Math.atan2(this.vy, this.vx);
    } else {
      currentMovementAngle = this.previousMovementAngle;
    }
    
    // Detect if turning and calculate turn curve
    let angleDiff = currentMovementAngle - this.previousMovementAngle;
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    
    this.isTurning = Math.abs(angleDiff) > this.turnThreshold;
    
    // Update swimming wave phase for snake/eel-like motion
    this.swimmingWavePhase += deltaTime * this.swimmingWaveSpeed;
    
    // Update swimming wave amplitude based on turning
    if (this.isTurning && currentSpeed > 0.001) {
      // Increase wave amplitude when turning (snake swimming motion)
      const maxTurnAngle = Math.PI / 4;
      const normalizedTurnAmount = Math.min(Math.abs(angleDiff) / maxTurnAngle, 1.0);
      this.targetSwimmingWaveAmplitude = normalizedTurnAmount * 0.3; // Reduced back to subtle wave
    } else {
      // Reduce wave amplitude when not turning (minimal idle motion)
      this.targetSwimmingWaveAmplitude = 0.05; // Very subtle idle motion
    }
    
    // Smoothly interpolate swimming wave amplitude
    const waveAmplitudeSmoothing = 0.1;
    this.swimmingWaveAmplitude += (this.targetSwimmingWaveAmplitude - this.swimmingWaveAmplitude) * waveAmplitudeSmoothing;
    
    // Calculate turn curve - curl the back portion in an arc when turning
    if (this.isTurning && currentSpeed > 0.001) {
      // Turn direction: positive = right turn, negative = left turn
      this.turnDirection = Math.sign(angleDiff);
      // Curve amount based on angle difference (how much it's turning)
      // Normalize angle difference to 0-1 range (max turn is 45 degrees)
      const maxTurnAngle = Math.PI / 4; // 45 degrees max
      const normalizedTurnAmount = Math.min(Math.abs(angleDiff) / maxTurnAngle, 1.0);
      // Target curve: stronger curve for larger turns, curve in turn direction
      // Make it much more pronounced for visible curling
      const curveAmount = normalizedTurnAmount; // Linear for responsive curve
      this.targetTurnCurve = curveAmount * this.turnDirection * 1.2; // Increased to 1.2 for much more apparent curve
    } else {
      // Not turning - straighten out smoothly
      this.turnDirection = 0;
      this.targetTurnCurve = 0;
    }
    
    // Smoothly interpolate turn curve for fluid motion
    // Much slower response for smoother, more graceful turning
    const curveSmoothing = this.isTurning ? 0.08 : 0.05; // Slower response for smoother turning
    this.turnCurve += (this.targetTurnCurve - this.turnCurve) * curveSmoothing;
    
    // Smoothly interpolate movement angle for rendering (very slow for smooth turning)
    const angleSmoothingFactor = 0.0075; // Half speed turning - reduced from 0.015
    let smoothedAngleDiff = currentMovementAngle - this.smoothedMovementAngle;
    while (smoothedAngleDiff > Math.PI) smoothedAngleDiff -= 2 * Math.PI;
    while (smoothedAngleDiff < -Math.PI) smoothedAngleDiff += 2 * Math.PI;
    
    // Limit turn rate to prevent sharp turns (max 20 degrees per update for very smooth turns)
    const maxTurnPerUpdate = Math.PI / 9; // 20 degrees max (reduced from 30 for slower turning)
    smoothedAngleDiff = Math.max(-maxTurnPerUpdate, Math.min(maxTurnPerUpdate, smoothedAngleDiff));
    
    this.smoothedMovementAngle += smoothedAngleDiff * angleSmoothingFactor;
    while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
    while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
    
    // Update previous movement angle
    this.previousMovementAngle = currentMovementAngle;
    
    // Avoidance logic (similar to worms but with larger radius)
    const avoidanceRadius = this.bodyRadius * 3;
    const mainBlobAvoidanceRadius = 150; // Larger avoidance radius
    const blobMaxSpeed = 0.06;
    const maxAvoidanceSpeed = blobMaxSpeed * 1.5; // Not as fast as smaller creatures
    let avoidanceX = 0;
    let avoidanceY = 0;
    let hasAvoidance = false;
    
    // Avoid other creatures
    for (const other of otherCreatures) {
      if (other.shouldRemove()) continue;
      
      const dx = other.getX() - this.x;
      const dy = other.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance < 0.1) continue; // Skip self
      
      if (distance < avoidanceRadius && distance > 0) {
        const avoidanceStrength = (avoidanceRadius - distance) / avoidanceRadius;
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
      
      if (distance < mainBlobAvoidanceRadius && distance > 0) {
        const avoidanceStrength = (mainBlobAvoidanceRadius - distance) / mainBlobAvoidanceRadius;
        avoidanceX -= (dx / distance) * avoidanceStrength;
        avoidanceY -= (dy / distance) * avoidanceStrength;
        hasAvoidance = true;
        
        const proximityFactor = 1.0 - (distance / mainBlobAvoidanceRadius);
        this.currentSpeed = this.baseSpeed + (maxAvoidanceSpeed - this.baseSpeed) * proximityFactor;
        this.speed = this.currentSpeed;
      } else {
        this.currentSpeed = this.baseSpeed;
        this.speed = this.currentSpeed;
      }
    } else {
      this.currentSpeed = this.baseSpeed;
      this.speed = this.currentSpeed;
    }
    
    // Update direction change timer
    this.directionChangeTimer += deltaTime;
    
    // Check edges
    const margin = this.getRadius() + 5;
    const nearLeftEdge = this.x - margin < 0;
    const nearRightEdge = this.x + margin > this.maxWidth;
    const nearTopEdge = this.y - margin < 0;
    const nearBottomEdge = this.y + margin > this.maxHeight;
    const nearEdge = nearLeftEdge || nearRightEdge || nearTopEdge || nearBottomEdge;
    
    // Change direction if needed (slower turning)
    if (nearEdge || hasAvoidance || this.directionChangeTimer >= this.directionChangeInterval) {
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      let currentAngle: number;
      if (currentSpeed > 0.001) {
        currentAngle = Math.atan2(this.vy, this.vx);
      } else {
        currentAngle = Math.random() * Math.PI * 2;
      }
      
      let newAngle: number;
      
      if (hasAvoidance) {
        const avoidanceAngle = Math.atan2(avoidanceY, avoidanceX);
        let angleDiff = avoidanceAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Maximum turn is 45 degrees
        const maxTurn = Math.PI / 4; // 45 degrees max
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        newAngle = currentAngle + angleDiff;
      } else if (nearEdge) {
        let awayX = 0;
        let awayY = 0;
        
        if (nearLeftEdge) awayX += 1;
        if (nearRightEdge) awayX -= 1;
        if (nearTopEdge) awayY += 1;
        if (nearBottomEdge) awayY -= 1;
        
        const desiredAngle = Math.atan2(awayY, awayX);
        let angleDiff = desiredAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        const maxTurn = Math.PI / 4; // 45 degrees max
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        newAngle = currentAngle + angleDiff;
      } else {
        // Random direction change within ±45 degrees max
        const maxTurn = Math.PI / 4; // 45 degrees max
        const randomOffset = (Math.random() - 0.5) * 2 * maxTurn;
        newAngle = currentAngle + randomOffset;
      }
      
      // Gradually move smoothedMovementAngle towards new angle (for smooth turning)
      // This ensures head leads and tail follows naturally
      const targetAngleDiff = newAngle - this.smoothedMovementAngle;
      let normalizedTargetDiff = targetAngleDiff;
      while (normalizedTargetDiff > Math.PI) normalizedTargetDiff -= 2 * Math.PI;
      while (normalizedTargetDiff < -Math.PI) normalizedTargetDiff += 2 * Math.PI;
      
      // Gradually turn towards new angle (very slow and smooth)
      const turnSmoothing = 0.01; // Half speed turn rate - reduced from 0.02
      this.smoothedMovementAngle += normalizedTargetDiff * turnSmoothing;
      while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
      while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
      
      if (this.directionChangeTimer >= this.directionChangeInterval) {
        this.directionChangeTimer = 0;
        this.directionChangeInterval = 3000 + Math.random() * 4000;
      }
    }
    
    // Always align velocity with smoothed movement angle (head direction)
    // This ensures movement is always forward (away from tail)
    const targetVx = Math.cos(this.smoothedMovementAngle) * this.speed;
    const targetVy = Math.sin(this.smoothedMovementAngle) * this.speed;
    
    // Smoothly interpolate velocity towards target (slower for smoother motion)
    const velocitySmoothing = 0.1; // Smooth velocity changes
    this.vx += (targetVx - this.vx) * velocitySmoothing;
    this.vy += (targetVy - this.vy) * velocitySmoothing;
    
    // Apply pull force if being pulled
    if (this.isBeingPulled) {
      const pullSpeed = 0.05; // Slower pull due to larger size
      this.x += this.pullForceX * pullSpeed * deltaTime;
      this.y += this.pullForceY * pullSpeed * deltaTime;
      this.clearPullForce();
    } else {
      // Normal movement
      this.x += this.vx * deltaTime;
      this.y += this.vy * deltaTime;
    }
    
    // Bounce off edges
    if (this.x - this.getRadius() < 0) {
      this.x = this.getRadius();
      this.vx = Math.abs(this.vx);
    }
    if (this.x + this.getRadius() > this.maxWidth) {
      this.x = this.maxWidth - this.getRadius();
      this.vx = -Math.abs(this.vx);
    }
    if (this.y - this.getRadius() < 0) {
      this.y = this.getRadius();
      this.vy = Math.abs(this.vy);
    }
    if (this.y + this.getRadius() > this.maxHeight) {
      this.y = this.maxHeight - this.getRadius();
      this.vy = -Math.abs(this.vy);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const savedAlpha = ctx.globalAlpha;
    const fadeProgress = this.getFadeOutProgress();
    ctx.globalAlpha = 0.75 * fadeProgress;
    
    const movementAngle = this.smoothedMovementAngle;
    
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(movementAngle);
    
    // Create one continuous shape: rounded front smoothly tapering to point at back
    // Like a sperm cell - smooth, continuous, thinner near head
    const numSegments = 50; // More segments for smooth continuous curve
    const bodyPoints: { x: number; y: number }[] = [];
    
    // Calculate dimensions - one continuous shape
    const frontMostX = this.bodyLength / 2;
    const tailEndX = -this.bodyLength / 2;
    
    // Generate top side - one continuous curve from front to back
    for (let i = 0; i <= numSegments; i++) {
      const t = i / numSegments; // 0 to 1 from front to back
      
      // Base position along the length (before curve)
      const baseX = frontMostX - t * this.bodyLength;
      
      // Width function: smooth continuous curve like a sperm cell
      // Thinner near head, smooth continuous taper to tail
      let width: number;
      
      // Use a smooth sigmoid-like curve for natural sperm cell shape
      // Maximum width is at about 20% from front, then smooth taper
      const maxWidthT = 0.2; // Where maximum width occurs
      const maxWidth = this.frontRadius * 0.5; // Thinner maximum width
      const tipRadius = 2.0; // Slightly more rounded tip where hair connects
      
      if (t < maxWidthT) {
        // Front section - smooth curve from rounded tip to max width
        const frontT = t / maxWidthT;
        // Smooth easing curve for rounded front
        const easedT = frontT * frontT * (3 - 2 * frontT); // Smoothstep
        // Start with small rounded tip, then ease to max width
        width = tipRadius + (maxWidth - tipRadius) * easedT;
      } else {
        // Smooth continuous taper from max width to zero
        const taperT = (t - maxWidthT) / (1 - maxWidthT); // 0 to 1
        // Smooth exponential taper for natural sperm-like shape
        const taperCurve = Math.pow(1 - taperT, 1.5); // Smooth curve
        width = maxWidth * taperCurve;
      }
      
      // Add multiple wave frequencies for continuous morphing
      // Waves push edges in and out while maintaining general shape
      const wave1 = Math.sin(this.morphPhase1 + t * Math.PI * this.morphFrequency1) * 0.15;
      const wave2 = Math.sin(this.morphPhase2 + t * Math.PI * this.morphFrequency2) * 0.1;
      const wave3 = Math.sin(this.morphPhase3 + t * Math.PI * this.morphFrequency3) * 0.08;
      const combinedWave = (wave1 + wave2 + wave3) * width; // Scale by width for proportional morphing
      
      // Apply snake/eel-like swimming wave - S-curve that propagates along body
      // Create a sine wave pattern that creates the swimming motion
      let swimmingX = baseX;
      let swimmingY = 0;
      
      // Wave propagates from head to tail (t=0 is head, t=1 is tail)
      // Use a sine wave with phase that propagates along the body
      const waveLength = 0.7; // Longer wavelength for smoother, less pronounced curve
      const wavePosition = t * Math.PI * 2 / waveLength; // Position along wave
      const wavePhase = this.swimmingWavePhase - wavePosition; // Propagating wave phase
      
      // Swimming wave amplitude - subtle S-curve for natural motion
      const waveAmplitude = this.swimmingWaveAmplitude * this.bodyLength * 0.5; // Reduced for subtle wave
      
      // Create S-curve: sine wave perpendicular to forward direction
      // The wave creates the snake-like side-to-side motion
      const swimmingWave = Math.sin(wavePhase) * waveAmplitude;
      
      // When turning, add directional bias to the wave (tail follows turn direction)
      let turnBias = 0;
      if (this.isTurning && Math.abs(this.turnCurve) > 0.001) {
        // Bias the wave in the turn direction, stronger towards tail (tail lags behind)
        const turnStrength = Math.abs(this.turnCurve);
        // Tail bias increases quadratically - tail follows head's direction change
        // Only apply to back 75% of body, with stronger effect at tail
        if (t > 0.25) {
          const backT = (t - 0.25) / 0.75; // 0 to 1 for back portion
          const tailBias = backT * backT; // Quadratic increase towards tail
          turnBias = this.turnDirection * turnStrength * tailBias * this.bodyLength * 0.4; // Subtle but visible
        }
      }
      
      // Apply swimming wave - creates S-curve motion
      swimmingY = swimmingWave + turnBias;
      
      // Also shift X slightly to follow the curve (creates arc shape)
      if (this.isTurning && Math.abs(this.turnCurve) > 0.001 && t > 0.25) {
        const backT = (t - 0.25) / 0.75;
        const arcXShift = -Math.abs(this.turnCurve) * backT * backT * this.bodyLength * 0.4;
        swimmingX = baseX + arcXShift;
      }
      
      // Final position: swimming wave + edge morphing
      const x = swimmingX;
      const y = swimmingY - width + combinedWave;
      
      bodyPoints.push({ x, y });
    }
    
    // Generate bottom side - reverse order for continuous shape
    for (let i = numSegments; i >= 0; i--) {
      const t = i / numSegments; // 0 to 1 from front to back
      
      // Base position along the length (before curve)
      const baseX = frontMostX - t * this.bodyLength;
      
      // Same width function as top - smooth continuous curve
      const maxWidthT = 0.2;
      const maxWidth = this.frontRadius * 0.5;
      const tipRadius = 2.0; // Slightly more rounded tip where hair connects
      
      let width: number;
      if (t < maxWidthT) {
        const frontT = t / maxWidthT;
        const easedT = frontT * frontT * (3 - 2 * frontT);
        // Start with small rounded tip, then ease to max width
        width = tipRadius + (maxWidth - tipRadius) * easedT;
      } else {
        const taperT = (t - maxWidthT) / (1 - maxWidthT);
        const taperCurve = Math.pow(1 - taperT, 1.5);
        width = maxWidth * taperCurve;
      }
      
      // Add multiple wave frequencies for continuous morphing (opposite phase for bottom)
      const wave1 = Math.sin(this.morphPhase1 + t * Math.PI * this.morphFrequency1) * 0.15;
      const wave2 = Math.sin(this.morphPhase2 + t * Math.PI * this.morphFrequency2) * 0.1;
      const wave3 = Math.sin(this.morphPhase3 + t * Math.PI * this.morphFrequency3) * 0.08;
      const combinedWave = (wave1 + wave2 + wave3) * width;
      
      // Apply snake/eel-like swimming wave (same as top)
      let swimmingX = baseX;
      let swimmingY = 0;
      
      // Same wave calculation as top side
      const waveLength = 0.7; // Longer wavelength for smoother curve
      const wavePosition = t * Math.PI * 2 / waveLength;
      const wavePhase = this.swimmingWavePhase - wavePosition;
      const waveAmplitude = this.swimmingWaveAmplitude * this.bodyLength * 0.5; // Subtle wave
      const swimmingWave = Math.sin(wavePhase) * waveAmplitude;
      
      let turnBias = 0;
      if (this.isTurning && Math.abs(this.turnCurve) > 0.001) {
        const turnStrength = Math.abs(this.turnCurve);
        // Tail bias - only apply to back 75% of body, stronger at tail
        if (t > 0.25) {
          const backT = (t - 0.25) / 0.75; // 0 to 1 for back portion
          const tailBias = backT * backT; // Quadratic increase towards tail
          turnBias = this.turnDirection * turnStrength * tailBias * this.bodyLength * 0.4; // Subtle but visible
        }
      }
      
      swimmingY = swimmingWave + turnBias;
      
      if (this.isTurning && Math.abs(this.turnCurve) > 0.001 && t > 0.25) {
        const backT = (t - 0.25) / 0.75;
        const arcXShift = -Math.abs(this.turnCurve) * backT * backT * this.bodyLength * 0.4;
        swimmingX = baseX + arcXShift;
      }
      
      // Final position: swimming wave + edge morphing
      const x = swimmingX;
      const y = swimmingY + width + combinedWave;
      
      bodyPoints.push({ x, y });
    }
    
    // Draw gradient layers for depth
    const gradientLayers = 5;
    const maxInset = Math.min(this.frontRadius / 3, this.bodyLength / 20);
    
    // Base color - darker (innermost)
    const baseR = Math.max(0, this.fillR - 55);
    const baseG = Math.max(0, this.fillG - 55);
    const baseB = Math.max(0, this.fillB - 55);
    
    // Lightest color at edges
    const lightR = Math.min(255, this.fillR + 30);
    const lightG = Math.min(255, this.fillG + 30);
    const lightB = Math.min(255, this.fillB + 30);
    
    // Draw gradient layers - one continuous shape
    for (let layer = gradientLayers; layer >= 0; layer--) {
      const insetProgress = layer / gradientLayers;
      const layerScale = 1 - (1 - insetProgress) * (maxInset / this.frontRadius);
      
      const lightness = insetProgress;
      const r = baseR + Math.floor((lightR - baseR) * lightness);
      const g = baseG + Math.floor((lightG - baseG) * lightness);
      const b = baseB + Math.floor((lightB - baseB) * lightness);
      const color = `rgba(${r}, ${g}, ${b}, 0.05)`;
      
      ctx.beginPath();
      for (let i = 0; i < bodyPoints.length; i++) {
        const point = bodyPoints[i];
        const scaledX = point.x * layerScale;
        const scaledY = point.y * layerScale;
        if (i === 0) {
          ctx.moveTo(scaledX, scaledY);
        } else {
          ctx.lineTo(scaledX, scaledY);
        }
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    
    // Draw border - one continuous shape
    ctx.beginPath();
    for (let i = 0; i < bodyPoints.length; i++) {
      const point = bodyPoints[i];
      if (i === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    }
    ctx.closePath();
    
    const borderR = Math.min(255, this.fillR + 40);
    const borderG = Math.min(255, this.fillG + 40);
    const borderB = Math.min(255, this.fillB + 40);
    const borderColor = `rgba(${borderR}, ${borderG}, ${borderB}, 0.7)`;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    
    // Draw hair at the front point (before restore, so it's in the same coordinate space)
    // Calculate the exact tip centerline point where the head ends
    const tipPoint = this.calculateTipPoint();
    this.drawFrontHairs(ctx, tipPoint);
    
    ctx.restore();
    
    ctx.globalAlpha = savedAlpha;
  }

  /**
   * Calculate the exact tip centerline point where the head ends
   * Returns the point in local coordinates
   */
  private calculateTipPoint(): { x: number; y: number } {
    const frontMostX = this.bodyLength / 2;
    const t = 0; // Very front tip
    
    // Base position at tip
    const baseX = frontMostX - t * this.bodyLength;
    
    // Apply swimming wave - at t=0, this gives the tip position
    const waveLength = 0.7;
    const wavePosition = t * Math.PI * 2 / waveLength;
    const wavePhase = this.swimmingWavePhase - wavePosition;
    const waveAmplitude = this.swimmingWaveAmplitude * this.bodyLength * 0.5;
    const swimmingWave = Math.sin(wavePhase) * waveAmplitude;
    
    // At t=0, no turn bias or arc shift (only applies to back 75%)
    const swimmingX = baseX;
    const swimmingY = swimmingWave;
    
    return { x: swimmingX, y: swimmingY };
  }

  /**
   * Draw a single hair extending forward from the front point of the stenta
   * Called within the body's coordinate transformation, so frontPoint is in local coordinates
   */
  private drawFrontHairs(ctx: CanvasRenderingContext2D, frontPoint: { x: number; y: number }): void {
    const hairLength = 13; // Same as zoa hair length
    
    // Use the same border color calculation as the body border
    const borderR = Math.min(255, this.fillR + 40);
    const borderG = Math.min(255, this.fillG + 40);
    const borderB = Math.min(255, this.fillB + 40);
    const hairColor = `rgba(${borderR}, ${borderG}, ${borderB}, 0.7)`;
    
    ctx.strokeStyle = hairColor;
    ctx.lineWidth = 1.5; // Match the body border line width
    
    // Front point is already in local coordinates (rotated/translated space)
    // Offset forward to attach at the edge of the rounded tip, but 2px closer to body
    const tipRadius = 2.0; // Match the rounded tip radius
    const borderOffset = tipRadius + 0.75 - 2.0; // Tip radius + half line width - 2px to start closer
    const frontPointLocalX = frontPoint.x + borderOffset; // Start closer to body
    const frontPointLocalY = frontPoint.y;
    
    // Single hair extending forward (in local coordinates, forward is +X direction)
    const baseDirX = 1; // Forward direction in local coordinates (+X)
    const baseDirY = 0;
    
    // Add subtle wiggle animation (perpendicular to forward direction)
    const wiggleAmount = 1.2;
    const wiggleSpeed = 0.8;
    const wiggle = Math.sin(this.morphTime * wiggleSpeed) * wiggleAmount;
    const wigglePerpX = 0; // Perpendicular to forward direction (in local space, this is +Y)
    const wigglePerpY = 1;
    
    // Calculate hair end position (in local coordinates)
    // The hair extends forward from the front point with wiggle
    const hairEndX = frontPointLocalX + baseDirX * hairLength + wigglePerpX * wiggle;
    const hairEndY = frontPointLocalY + baseDirY * hairLength + wigglePerpY * wiggle;
    
    // Draw hair with slight curve
    ctx.beginPath();
    ctx.moveTo(frontPointLocalX, frontPointLocalY);
    
    // Add slight curve for organic feel
    const midX = (frontPointLocalX + hairEndX) / 2;
    const midY = (frontPointLocalY + hairEndY) / 2;
    
    const waveAmount = 1.0;
    const waveDirection = Math.sin(this.morphTime * 0.8);
    
    const dirX = hairEndX - frontPointLocalX;
    const dirY = hairEndY - frontPointLocalY;
    const dirLength = Math.sqrt(dirX * dirX + dirY * dirY);
    
    if (dirLength > 0) {
      const perpX = -dirY / dirLength;
      const perpY = dirX / dirLength;
      
      const controlX = midX + perpX * waveAmount * waveDirection;
      const controlY = midY + perpY * waveAmount * waveDirection;
      
      ctx.quadraticCurveTo(controlX, controlY, hairEndX, hairEndY);
    } else {
      ctx.lineTo(hairEndX, hairEndY);
    }
    
    ctx.stroke();
  }
}

